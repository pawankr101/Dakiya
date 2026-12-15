import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));

export const DAKIYA_ENV = process.env.DAKIYA_ENV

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
    rootRoutePrefix: '/api/v1',
    trustProxy: process.env.DAKIYA_SERVER_TRUST_PROXY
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
    sessionTTLMS: 60 * 60 * 24 * 7 * 1000, // 7 days in milliseconds
    passwordHashing: {
        saltLength: 32,
        keyLength: 64
    }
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
