import { Exception, Guards, getUuid } from '@dakiya/utils';
import Fastify, { type FastifyServerFactory } from 'fastify';
import { API_DOCS, HTTP_SERVER } from '../config';
import { type HttpSecurity, HttpServer, type HttpVersion, type RequestListener, type Server, type ServerOptions, WsServer } from '../servers';
import { AppRoutes } from './app.route';
import { AppPlugins } from './plugins';
import type { AppFastify, AppHttpSecurity, AppHttpVersion } from './types';

type ApplicationOptions<hv extends HttpVersion = AppHttpVersion, hs extends HttpSecurity = AppHttpSecurity> = {
    httpVersion: hv;
    httpSecurity: hs;
    host: string;
    port: number;
};

const parseTrustProxy = (raw?: string): string | boolean | string[] | ((address: string, hop: number) => boolean) | undefined => {
    raw = raw?.trim();
    if (!raw || raw === 'false') return false;
    if (raw === 'true') return true;

    if (/^\d+$/.test(raw)) {
        const hops = Number(raw);
        return (_address: string, hop: number) => hop < hops;
    }

    return raw.includes(',')
        ? raw.split(',').map((s) => s.trim()).filter(Boolean)
        : raw;
};

export class Application<hv extends HttpVersion = AppHttpVersion, hs extends HttpSecurity = AppHttpSecurity> {
    /** Random Hash for Private Constructor */
    static readonly #staticHash: string = getUuid();

    readonly #httpVersion: hv; readonly #httpSecurity: hs;
    readonly #httpServer: HttpServer<hv, hs>;
    readonly #fastifyApp: AppFastify;
    #shuttingDown = false;

    private constructor(hv: hv, hs: hs, privateHash: string) {
        if (privateHash !== Application.#staticHash) {
            throw new Exception(`'Application' class constructor can not be called from outside.`, {
                code: 'DAKIYA_APP_ERROR'
            });
        }

        this.#httpVersion = hv;
        this.#httpSecurity = hs;
        const serverOptions: ServerOptions<hv, hs> = {};
        if (hv === 'http2' && hs === 'https') {
            (serverOptions as ServerOptions<'http2', 'https'>).allowHTTP1 = true;
        }
        this.#httpServer = HttpServer.build(hv, hs, serverOptions);
        this.#fastifyApp = Fastify({
            serverFactory: ((requestHandler: RequestListener<hv>): Server<hv, hs> => {
                const server: HttpServer<hv, hs> = this.#httpServer;
                return server.addRequestListener(requestHandler);
            }) as unknown as FastifyServerFactory<Server>,
            genReqId: () => getUuid(true),
            pluginTimeout: 30000,
            trustProxy: parseTrustProxy(HTTP_SERVER.trustProxy)
        });
    }

    #setupServerLevelHandlers() {
        // Handle client errors globally for the server
        this.#httpServer.addClientErrorHandler((err, socket) => {
            if(err.code !== 'ECONNRESET' && socket.writable) {
                console.error(new Exception(err, { code: 'DAKIYA_CLIENT_ERROR' }));
                socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
            }
        });

        // Enable WebSocket connections on the server
        // this.#httpServer.enableWebSocketConnection();
    }

    async #setupApplication() {
        try {
            this.#setupServerLevelHandlers();
            await this.#fastifyApp.register(AppPlugins);
            await this.#fastifyApp.register(AppRoutes, { prefix: HTTP_SERVER.rootRoutePrefix });
        } catch (error) {
            throw Exception.from(error as Exception, { code: 'APPLICATION_SETUP_ERROR' });
        }
    }

    #shutdown = async (signal: string, exitCode = 0): Promise<void> => {
        if (this.#shuttingDown) return;
        this.#shuttingDown = true;

        console.log(`\u001b[33m  [S] Received ${signal}. Initiating graceful shutdown...`);

        const forceExitTimer = setTimeout(() => {
            console.error('\u001b[31m  [S] Graceful shutdown timed out. Forcing exit.');
            process.exit(1);
        }, 15000).unref();

        try {
            await WsServer.close();
            // Stops accepting new HTTP connections, drains in-flight requests,
            // and runs startup.ts's onClose hook (HLC save -> PG.close -> Nats.close)
            await this.#fastifyApp.close();
            clearTimeout(forceExitTimer);
            console.log('\u001b[34m  [S] Graceful shutdown complete.');
            process.exit(exitCode);
        } catch (error) {
            console.error('\u001b[31m  [S] Error during graceful shutdown:', error);
            process.exit(1);
        }
    }

    #registerShutdownHandlers(): void {
        process.once('SIGTERM', () => this.#shutdown('SIGTERM', 0));
        process.once('SIGINT', () => this.#shutdown('SIGINT', 0));
        process.once('unhandledRejection', (reason) => {
            console.error('\u001b[31m  [S] Unhandled promise rejection:', reason);
            this.#shutdown('unhandledRejection', 1);
        });
        process.once('uncaughtException', (error) => {
            console.error('\u001b[31m  [S] Uncaught exception:', error);
            this.#shutdown('uncaughtException', 1);
        });
    }

    /**
     * Initializes and starts the application server.
     *
     * This method orchestrates the entire server startup sequence. It first
     * sets up the core application logic via `#setupApplication`. It then waits
     * for the Fastify instance to be ready.
     *
     * If an error occurs during the application setup, it logs the error and
     * terminates the process.
     *
     * Upon successful setup, it starts the HTTP server on the configured host and
     * port. It handles server startup errors, such as a port being in use (`EADDRINUSE`),
     * logs a descriptive message, and exits. On a successful start, it logs the
     * server's base URL and process ID to the console.
     *
     * @returns `Promise<void>`
     *
     * @remarks
     * A promise that resolves when the startup process is initiated.
     * Note that the process will exit on failure or continue running on success,
     * managed by internal callbacks.
     */
    async start(host: string, port: number) {
        try {
            this.#registerShutdownHandlers();
            await this.#setupApplication();
            await this.#fastifyApp.ready();
            this.#httpServer.start({ host, port }, {
                onError: (error) => {
                    console.log(`\u001b[33m  [S] Api Server stopped.`);
                    console.log(`\u001b[33m      ERROR: ${error.message}`);
                    process.exit(1);
                },
                listener: () => {
                    console.log(`\u001b[34m  [S] Server Started:`);
                    console.log(`\u001b[34m  [S] Server info:`);
                    console.log(`\u001b[34m      Base URL: ${this.#httpSecurity}://${host}:${port}`);
                    console.log(`\u001b[34m      Swagger URL: ${this.#httpSecurity}://${host}:${port}${API_DOCS.routePrefix}`);
                    console.log(`\u001b[34m      Network Protocol: ${this.#httpVersion}`);
                    console.log(`\u001b[34m      Process id: ${process.pid}`);
                }
            });
        } catch (error) {
            console.log(`\u001b[31m  [S] Api Server Could not get started.`);
            console.log(`\u001b[31m      ERROR: ${(error as Exception).stack}`);
            process.exit(1);
        }
    }

    static readonly #getApplication = (() => {
        let app: Application<HttpVersion, HttpSecurity> | null = null;
        return <hv extends HttpVersion, hs extends HttpSecurity>(hv: hv, hs: hs): Application<hv, hs> => {
            if (!hv) throw new Exception(`'httpVersion' is required to get Application instance.`, { code: 'DAKIYA_APP_ERROR' });
            if (!hs) throw new Exception(`'httpSecurity' is required to get Application instance.`, { code: 'DAKIYA_APP_ERROR' });
            if (Guards.isNull(app)) {
                app = new Application(hv, hs, Application.#staticHash);
            }
            return app as Application<hv, hs>;
        }
    })();

    static run<hv extends HttpVersion, hs extends HttpSecurity>(options: ApplicationOptions<hv, hs>) {
        const { httpVersion: hv, httpSecurity: hs, host, port } = options;
        const app = Application.#getApplication(hv, hs);
        if (Guards.isString(host) && Guards.isNumber(port)) {
            return app.start(host, port);
        }
        return Promise.reject(new Exception(`'host' and 'port' are required to start the application server.`, { code: 'DAKIYA_APP_ERROR' }));
    }
}
