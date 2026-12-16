import { randomBytes } from "node:crypto";
import { rm, watch } from "node:fs";
import { createServer, Server } from "node:http";
import { resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import MIME from "mime/lite";
import { compileAsync } from 'sass';

/******************** CONFIGURATIONS: Start ********************/
const CWD = fileURLToPath(new URL(".", import.meta.url));
const CONFIG = {
    srcDir: resolvePath(CWD, "src"),
    publicDir: resolvePath(CWD, "dist"),
    tsconfig: resolvePath(CWD, "tsconfig.json"),
    tsconfigProd: resolvePath(CWD, "tsconfig.prod.json"),
    entryPoints: [
        { in: resolvePath(CWD, "src", "index.html"), out: "index" },
        { in: resolvePath(CWD, "src", "index.tsx"), out: "main" },
        { in: resolvePath(CWD, "src", "workers/index.ts"), out: "worker" },
        { in: resolvePath(CWD, "src", "assets/dakiya.ico"), out: "favicon" }
    ],
    alias: {
        "@dakiya/utils": resolvePath(CWD, "../packages/utils/src/index.ts"),
        "@dakiya/schemas": resolvePath(CWD, "../packages/schemas/src/index.ts")
    },
    target: ["ES2022", "chrome120", "firefox121", "edge120", "safari17"],
    host: process.env.HOST || "127.0.0.1",
    port: Number.parseInt(process.env.PORT, 10) || 4000,
    watcherDelay: 2000,
    logBuildResult: false,
    cachesIndexHtml: true
};
/********************* CONFIGURATIONS: End *********************/

/************************ Types: Start ************************/
/**
 * @typedef {{ publicDir: string, srcDir: string, entryPoints: [{in: string, out: string}], tsconfig: string, target: Array<string>, isProd?: boolean, cachesIndexHtml?: boolean, logBuildResult?: boolean, alias: {[key: string]: string} }} BuilderOptions
 * @typedef {{ host: string, port: number, watchDir?: string, watcherDelay?: number }} ServerOptions
 */
/************************ Types: End *************************/

/*********************** Utils: Start ************************/
/**
 * generates a unique identifier string
 * @returns {string}
 */
function generateId() {
    return randomBytes(4).toString('hex');
}

/**
 * Custom esbuild plugin for global `.scss` and scoped `.module.scss` files.
 * @param {boolean} isProd
 * @returns {import('esbuild').Plugin}
 */
const scssPlugin = (isProd, srcDir) => ({
	name: 'dakiya-scss',
	setup(build) {
		build.onLoad({ filter: /\.scss$/ }, async (args) => {
			const result = await compileAsync(args.path, {
				style: isProd ? 'compressed' : 'expanded',
				sourceMap: !isProd,
				loadPaths: srcDir ? [srcDir] : []
			});

			let contents = result.css;
			if (!isProd && result.sourceMap) {
				const encodedMap = Buffer.from(JSON.stringify(result.sourceMap)).toString('base64');
				contents += `\n/*# sourceMappingURL=data:application/json;base64,${encodedMap} */`;
			}

			const watchFiles = result.loadedUrls
				.filter((url) => url.protocol === 'file:')
				.map((url) => fileURLToPath(url));

			return {
				contents,
				loader: args.path.endsWith('.module.scss') ? 'local-css' : 'css',
				watchFiles
			};
		});
	}
});
/************************ utils: End *************************/

/**
 * Static file cache manager
 */
class StaticFiles {
    /** @type {{[filename: string]: Uint8Array}} */
    #cachedFiles = Object.create(null);

    /**
     * ##### gets a cached file
     * @param {string} filename
     * @return {Uint8Array}
     */
    getFile(filename) {
        return this.#cachedFiles[filename];
    }

    /**
     * ##### puts a file into cache
     * @param {string} filename
     * @param {Uint8Array} file
     */
    putFile(filename, file) {
        this.#cachedFiles[filename] = file;
    }

    /**
     * ##### Remove all cached files
     */
    removeAllFiles() {
        this.#cachedFiles = Object.create(null);
    }
}

/**
 * Project builder using esbuild
 */
class ProjectBuilder {
    /************************ Types: Start ************************/
    /**
     * @typedef { import('esbuild').BuildOptions } BuildOptions
     * @typedef { import('esbuild').BuildResult<BuildOptions> } BuildResult
     * @typedef { import('esbuild').Message } BuilderMessage
     * @typedef { import('esbuild').OutputFile } OutputFile
     */
    /************************ Types: End *************************/

    static #staticHash = generateId();

    /** @type {BuildOptions} */
    static #DEFAULT_BUILD_OPTIONS = {
        bundle: true,
        platform: "browser",
        format: "esm",
        loader: {
            ".ts": "ts",
            ".tsx": "tsx",
            ".css": "css",
            ".json": "json",
            ".html": "copy",
            ".ttf": "file",
            ".ico": "copy",
        },
    };

    /** @type {boolean} */
    #isProd = false;

    /** @type {BuildOptions} */
    #buildOptions = null;

    /** @type {StaticFiles} */
    cache = null;

    /** @type {boolean} */
    #cachesIndexHtml = false;

    /** @type {boolean} */
    #logBuildResult = false;

    /**
     * @param {string} privateHash
     * @param {BuilderOptions} param1
     */
    constructor(privateHash,{ publicDir, srcDir, entryPoints, tsconfig, target, alias, isProd, cachesIndexHtml, logBuildResult }) {
        if (privateHash !== ProjectBuilder.#staticHash) {
            throw new Error(`'ProjectBuilder' class constructor can not be called from outside.`);
        }

        this.#isProd = Boolean(isProd);

        this.#buildOptions = {
            ...ProjectBuilder.#DEFAULT_BUILD_OPTIONS,
            plugins: [scssPlugin(this.#isProd, srcDir)],
            outdir: publicDir,
            entryPoints,
            tsconfig,
            target,
            alias,
            minify: this.#isProd,
            treeShaking: this.#isProd,
            write: this.#isProd,
        };

        if(this.#isProd) {
            this.#buildOptions.sourcemap = false;
            this.#buildOptions.legalComments = 'linked';
        } else {
            this.#buildOptions.sourcemap = 'inline';

            this.#cachesIndexHtml = Boolean(cachesIndexHtml);
            this.#logBuildResult = Boolean(logBuildResult);
            this.cache = new StaticFiles();
        }
    }

    /**
     * ###### console out build errors and warnings
     * @param {{warnings: BuilderMessage[], errors: BuilderMessage[]}} result
     */
    #logBuilderError(result) {
        if (result.warnings?.length) {
            const warnings = result.warnings.map((w) => w.text);
            console.warn("Warnings:", warnings);
        }
        if (result.errors?.length) {
            const errors = result.errors.map((e) => e.text);
            console.error("Errors:", errors);
        }
    }

    /**
     * ###### console out build result
     * @param {BuildResult} res
     */
    #logBuilderResult(res) {
        if (res.outputFiles?.length) {
            const outputFiles = res.outputFiles.map((f) => f.path);
            console.log("Output Files:", outputFiles);
        }
        this.#logBuilderError(res);
    }

    /**
     * #### deletes all files in a directory
     * @param {string} dir
     * @return {Promise<void>}
     */
    #deleteFilesinDir(dir) {
        return new Promise((success, failure) => {
            rm(dir, { recursive: true, force: true }, (error) => {
                if (error) failure(error);
                else success();
            });
        });
    }

    /**
     * #### prod build process
     * @return {Promise<void>}
     */
    async #prodBuild() {
        try {
            await this.#deleteFilesinDir(this.#buildOptions.outdir);
            await build(this.#buildOptions);
        } catch (error) {
            if (error.errors || error.warnings) this.#logBuilderError(error);
            else console.error(error);
        }
    }

    /**
     * ##### updates the static file cache
     * @param {OutputFile[]} newFiles
     * @param {boolean} [retainIndexHtml]
     */
    #updateCache(newFiles) {
        let indexHtml = null;
        if (this.#cachesIndexHtml) indexHtml = this.cache.getFile("index.html");
        this.cache.removeAllFiles();
        newFiles.forEach((file) => {
            const i = file.path.lastIndexOf("/");
            this.cache.putFile(
                i > -1 ? file.path.slice(i + 1) : file.path,
                file.contents,
            );
        });
        if (indexHtml) this.cache.putFile("index.html", indexHtml);
    }

    /**
     * #### dev build process
     */
    async #devBuild() {
        try {
            await this.#deleteFilesinDir(this.#buildOptions.outdir);
            const res = await build(this.#buildOptions);
            if (this.#logBuildResult) this.#logBuilderResult(res);
            this.#updateCache(res.outputFiles || []);
        } catch (error) {
            if (error.errors || error.warnings) this.#logBuilderError(error);
            else console.error(error);
        }
    }

    /**
     * #### build project
     */
    async build() {
        if (this.#isProd) {
            await this.#prodBuild();
        } else {
            await this.#devBuild();
        }
    }

    /**
     * ### gets a new ProjectBuilder instance
     * @param {BuilderOptions} options
     * @returns {ProjectBuilder}
     */
    static getBuilder(options) {
        return new ProjectBuilder(ProjectBuilder.#staticHash, options);
    }
}


/**
 * Static file server
 */
const StaticServer = (() => {
    /**
     * @typedef {{
     *     start(builderOptions: BuilderOptions, serverOptions: ServerOptions) => Promise<void>
     * }} StaticServer
     * @type {StaticServer}
     */
    const StaticServer = Object.create(null);

    /** @type {Server} */
    let server = null;

    /** @type {StaticFiles} */
    let fileSource = null;

    /**
     * #### gets the requested file from the static file sources
     * @param {string} url
     * @return {{name: string, size: number, contents: Uint8Array}}
     */
    const getRequestedFile = (url) => {
        if (!fileSource) return null;
        let path = url.split("?")[0];
        if (path.startsWith('/')) path = path.slice(1);
        if (!path) path = "index.html";

        let file = fileSource.getFile(path);
        if (!file) {
            path = "index.html";
            file = fileSource.getFile(path);
        }

        return file ? { name: path, size: file.length, contents: file } : null;
    }

    /**
     * #### handles incoming requests
     * @param {import("http").IncomingMessage} request
     * @param {import("http").ServerResponse} response
     * @param {StaticFiles} source
     */
    const requestHandler = (request, response) => {
        const file = getRequestedFile(request.url);
        if (file) {
            response.writeHead(200, "Success", {
                "content-type": MIME.getType(file.name),
                "content-length": file.size,
            });
            response.end(file.contents);
        } else {
            response.writeHead(404, "Resource not found.", {
                "content-type": MIME.getType("json"),
            });
            response.end('{"message": "Resource not found."}');
        }
    };

    /**
     * #### Start the static files server
     * @param {string} host
     * @param {number} port
     * @return {Promise<void>}
     */
    const startServer = (host, port) => {
        return new Promise((success, failure) => {
            // create server
            const s = createServer(requestHandler);
            s.on("error", failure);

            if (server) server.close();
            server = s;

            server.listen(port, host, () => {
                console.log(`\u001b[32m  [C] Client Application Started.`);
                console.log(`\u001b[32m  [C] Client Application listening at => \u001b[34mhttp://${host}:${port}`);
                success();
            });
        });
    }

    /**
     * #### watches a directory for changes
     * @param {string} watchDir
     * @param {number} watcherDelay
     * @param {ProjectBuilder} builder
     * @return {void}
     */
    const watchDirectory = (watchDir, watcherDelay, builder) => {
        let timer = null;
        let isBuilding = false, needRebuild = false;
        const rebuild = () => {
            isBuilding = true;
            needRebuild = false;
            console.log(`\u001b[36m  [C] Changes found.`);
            builder.build().then(() => {
                console.log(`\u001b[32m  [C] Changes applied.`);
            }).catch((error) => {
                console.error(error);
            }).finally(() => {
                isBuilding = false;
                if (needRebuild) {
                    if (timer) clearTimeout(timer);
                    timer = setTimeout(rebuild, watcherDelay);
                }
            });
        }

        watch(watchDir, { recursive: true }, () => {
            if(isBuilding) {
                needRebuild = true;
            } else {
                if(timer) clearTimeout(timer);
                timer = setTimeout(rebuild, watcherDelay);
            }
        });
    }

    /**
     * ### starts the static file server and builds the project
     */
    StaticServer.start = async (builderOptions, serverOptions) => {
        try {
            const builder = ProjectBuilder.getBuilder(builderOptions);
            await builder.build();
            fileSource = builder.cache;

            await startServer(serverOptions.host, serverOptions.port);
            if (serverOptions.watchDir) {
                watchDirectory(
                    serverOptions.watchDir,
                    serverOptions.watcherDelay,
                    builder,
                );
            }
        } catch (error) {
            console.error(error);
            throw error;
        }
    };

    return StaticServer;
})();

(function start() {
    if (process.argv.includes("--build")) {
        ProjectBuilder.getBuilder({
            publicDir: CONFIG.publicDir,
            srcDir: CONFIG.srcDir,
            entryPoints: CONFIG.entryPoints,
            tsconfig: CONFIG.tsconfigProd,
            target: CONFIG.target,
            isProd: true,
            alias: CONFIG.alias,
        }).build();
    } else {
        StaticServer.start(
            {
                publicDir: CONFIG.publicDir,
                entryPoints: CONFIG.entryPoints,
                tsconfig: CONFIG.tsconfig,
                target: CONFIG.target,
                cachesIndexHtml: CONFIG.cachesIndexHtml,
                logBuildResult: CONFIG.logBuildResult,
            },
            {
                host: CONFIG.host,
                port: CONFIG.port,
                watchDir: CONFIG.srcDir,
                watcherDelay: CONFIG.watcherDelay,
            },
        );
    }
})();
