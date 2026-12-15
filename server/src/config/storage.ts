export const DB = {
    host: process.env.DAKIYA_DB_HOST,
    port: Number.parseInt(process.env.DAKIYA_DB_PORT, 10),
    database: process.env.DAKIYA_DB_DATABASE,
    user: process.env.DAKIYA_DB_USER,
    password: process.env.DAKIYA_DB_PASSWORD,
    deleteOldDatabase: process.env.DAKIYA_DB_DELETE_OLD_DATABASE === 'true',
    maxPoolSize: 20,
    idleTimeout: 30, // 30 seconds
    connectionTimeout: 5, // 5 seconds
    pingTimeoutMS: 5 * 1000, // 5 seconds
    syncBoundaryInMS: 30 * 24 * 60 * 60 * 1000, // 30 days in milliseconds
    syncLookBackInMS: 5 * 1000  // 5 seconds MVCC commit buffer
}

export const NATS = {
    connectionName:'dakiya-nats',
    host: process.env.DAKIYA_NATS_HOST,
    port: Number.parseInt(process.env.DAKIYA_NATS_PORT, 10),
    user: process.env.DAKIYA_NATS_USER,
    password: process.env.DAKIYA_NATS_PASSWORD
}

export const CACHE = {
    database: process.env.DAKIYA_CACHE_DATABASE,
    maxTtlMS: 15 * 24 * 60 * 60 * 1000 // 15 days in milliseconds
}
