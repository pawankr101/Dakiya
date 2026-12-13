import { Exception } from '@dakiya/utils';
import postgres, { type Sql } from 'postgres';
import { DB } from '../../../config';
import { createDbIfNotExists, initTables } from './queries/db';

export interface PG {
    /**
     * Returns the SQL connection instance.
     */
    get sql(): Sql;

    /**
     * Initializes the PostgreSQL connection and sets up the necessary tables if they do not already exist.
     * This method should be called before accessing the `sql` property to ensure that the connection is established and ready for use.
     */
    init(): Promise<void>;

    /**
     * Checks the health of the PostgreSQL connection by executing a simple query.
     * @returns A promise that resolves to true if the connection is healthy, or false if there is an issue with the connection.
     */
    ping(): Promise<boolean>;

    /**
     * Fetch current timestamp in milliseconds from the PostgreSQL server.
     * @returns A promise that resolves to the current timestamp in milliseconds since the Unix epoch.
     * @throws An exception if there is an issue with the connection or if the query fails.
     */
    now(): Promise<number>;

    /**
     * Closes the PostgreSQL connection.
     * This method should be called when the connection is no longer needed to release resources.
     */
    close(): Promise<void>;
}

export const PG: PG = (() => {
    let connection = null as unknown as Sql, isConnected = false;
    const PG: PG = Object.create(null);

    Object.defineProperty<PG>(PG, 'sql', {
        get() {
            if (!isConnected) throw new Exception('PostgreSQL connection is not initialized. Call PG.init() before accessing the sql property.', { code: 'DAKIYA_PG_ERROR' });
            return connection;
        }
    });

    PG.init = async () => {
        try {
            if (isConnected) return;
            await createDbIfNotExists();
            const { host, port, database, user, password, maxPoolSize: max, idleTimeout: idle_timeout, connectionTimeout: connect_timeout } = DB;
            connection = postgres({
                host, port, database, user, password, max, idle_timeout, connect_timeout,
                transform: {
                    ...postgres.camel,
                    value: {
                        from: (value) => (value === null ? undefined : value)
                    }
                },
                onnotice: () => { }, // Disable notice messages from PostgreSQL
                types: {
                    date: {
                        to: 1082,
                        from: [1082],
                        serialize: (value: string) => value,
                        parse: (raw: string) => raw // Keep 'YYYY-MM-DD' as a string
                    },
                    timestamptz: (() => {
                        const sharedDate = new Date(0);
                        return {
                            to: 1184,
                            from: [1184],
                            // INBOUND (Node -> Postgres): Expects ISO string (or Date/epoch if normalized)
                            serialize: (value: number | string | Date) => {
                                if (typeof value === 'number') {
                                    sharedDate.setTime(value);
                                    return sharedDate.toISOString();
                                }
                                return value instanceof Date ? value.toISOString() : value;
                            },
                            // OUTBOUND (Postgres -> Node): Convert Postgres TIMESTAMPTZ text to Node.js Date timestamp
                            parse: (raw: string) => Date.parse(raw)
                        };
                    })()
                }
            });
            isConnected = true;
            await initTables(connection);
            console.log(`\u001b[34m  [S] PostgreSQL connection established and tables initialized successfully.`);
        } catch (error) {
            throw Exception.from(error as Error, { code: 'DAKIYA_PG_ERROR' });
        }
    };

    PG.ping = async () => {
        if (!isConnected) return false;
        let timer: NodeJS.Timeout | undefined;
        const query = connection`SELECT 1`;
        query.catch(() => {});
        try {
            await Promise.race([
                query,
                new Promise<never>((_, reject) => {
                    timer = setTimeout(() => {
                        query.cancel();
                        reject(new Error('PG ping timeout'));
                    }, DB.pingTimeoutMillis);
                })
            ]);
            return true;
        } catch {
            return false;
        } finally {
            clearTimeout(timer);
        }
    };

    PG.now = async () => {
        if (!isConnected) throw new Exception('PostgreSQL connection is not established.', { code: 'DAKIYA_PG_ERROR' });
        try {
            const [{dt}] = await connection<{ dt: string; }[]>`SELECT (EXTRACT(EPOCH FROM NOW()) * 1000)::bigint AS dt`;
            return Number(dt);
        } catch (error) {
            throw Exception.from(error as Error, { code: 'DAKIYA_PG_ERROR' });
        }
    };

    PG.close = async () => {
        if (isConnected || connection) {
            await connection.end({ timeout: DB.connectionTimeout });
            connection = null as unknown as Sql;
            isConnected = false;
            console.log('DB connection closed successfully.');
        }
    };

    return Object.freeze(PG);
})();
