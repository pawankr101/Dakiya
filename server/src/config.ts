import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));

export const ENV = {
    DAKIYA_ENV: process.env.DAKIYA_ENV,
    WS_NO_BUFFER_UTIL: true,
    WS_NO_UTF_8_VALIDATE: true
}

export const APP_CONFIG = {
    name: 'Dakiya',
    description: 'This is a chat app which provide end to end communication solution.',
    timezone: 'UTC'
}

export const API_DOCS = {
    routePrefix: '/docs',
    title: 'Dakiya API Documentation',
    description: 'API documentation for Dakiya',
    version: '1.0.0',
    externalDocs: {
        url: 'https://github.com/pawankr101/Dakiya/blob/master/README.md',
        description: 'Dakiya readme Docs'
    },
    license: {
        name: 'MIT License',
        url: 'https://github.com/pawankr101/Dakiya/blob/master/LICENSE.md'
    }
}

export const HTTP_SERVER = {
    httpVersion: 'http1' as const,
    httpSecurity: 'http' as const,
    host: process.env.DAKIYA_SERVER_HOST,
    port: Number.parseInt(process.env.DAKIYA_SERVER_PORT, 10),
    rootRoutePrefix: '/api/v1'
};

export const THREADING = {
    workersIndexFile: resolve(ROOT_DIR, 'worker.js'),
    maxThreadsAllowed: 4, // setting 0 will set the number of threads to the number of CPU cores available
    maxThreadIdleTimeInMS: 60000,
    maxTryAttempt: 3
}

export const AUTH = {
    jwtSecret: process.env.DAKIYA_JWT_SECRET,
    cacheKeyPrefix: '__dakiya_session__',
    sessionTTLInSeconds: 60 * 60 * 24 * 7, // 7 days in seconds
    passwordHashing: {
        saltLength: 32,
        keyLength: 64
    }
}

export const DB = {
    host: process.env.DAKIYA_DB_HOST,
    port: Number.parseInt(process.env.DAKIYA_DB_PORT, 10),
    database: process.env.DAKIYA_DB_DATABASE,
    user: process.env.DAKIYA_DB_USER,
    password: process.env.DAKIYA_DB_PASSWORD,
    deleteOldDatabase: process.env.DAKIYA_DB_DELETE_OLD_DATABASE === 'true',
    maxPoolSize: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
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
    maxTTL: 15 * 24 * 60 * 60 // 15 days in seconds
}

export const HLC = {
    cacheKey: '__dakiya_last_hlc__',
    maxOffsetToleranceMS: 1000 * 60 * 60 * 24, // 24 hours in milliseconds
    offsetUpdateIntervalMS: 1000 * 60 * 15 // 15 minutes in milliseconds
}

export const LOGGING = {
    level: process.env.DAKIYA_LOGGING_LEVEL || 'info',
    prettyPrint: process.env.DAKIYA_LOGGING_PRETTY_PRINT === 'true',
    logToFile: process.env.DAKIYA_LOGGING_LOG_TO_FILE === 'true',
    logFilePath: resolve(ROOT_DIR, 'logs', 'dakiya.log')
}
