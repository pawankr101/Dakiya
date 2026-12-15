import { freeze } from '@dakiya/utils';
import type { ThrottleRule } from '../types';

const THROTTLE_RULES = {
    global: {
        scope: 'global',
        keyBy: 'ip',
        max: 120,
        windowMS: 60 * 1000, // 1 minute (2 req/sec sustained)
        burst: 20, // caps instantaneous spikes to 20 instead of 120
        failClosed: false
    },
    authLoginIp: {
        scope: 'auth:login:ip',
        keyBy: 'ip',
        max: 20,
        windowMS: 15 * 60 * 1000, // 15 minutes
        burst: 10,
        failClosed: true
    },
    authLoginIdentifier: {
        scope: 'auth:login:identifier',
        keyBy: 'identifier',
        max: 5,
        windowMS: 15 * 60 * 1000, // 15 minutes
        failClosed: true
    },
    authRegisterIp: {
        scope: 'auth:register:ip',
        keyBy: 'ip',
        max: 5,
        windowMS: 60 * 60 * 1000, // 1 hour
        failClosed: true
    },
    authLogout: {
        scope: 'auth:logout',
        keyBy: 'user',
        max: 10,
        windowMS: 60 * 1000, // 1 minute
        failClosed: false
    },
    syncPull: {
        scope: 'sync:pull',
        keyBy: 'user',
        max: 30,
        windowMS: 60 * 1000, // 1 minute
        burst: 10,
        failClosed: false
    },
    syncPush: {
        scope: 'sync:push',
        keyBy: 'user',
        max: 60,
        windowMS: 60 * 1000, // 1 minute
        burst: 15,
        failClosed: false
    },
    systemTime: {
        scope: 'system:time',
        keyBy: 'ip',
        max: 30,
        windowMS: 60 * 1000, // 1 minute
        failClosed: false
    }
} as const satisfies Record<string, ThrottleRule>;

export const THROTTLE = freeze({
    enabled: process.env.DAKIYA_THROTTLE_ENABLED !== 'false',
    database: process.env.DAKIYA_THROTTLE_DATABASE || 'dakiya_throttler',
    maxBytes: Number(process.env.DAKIYA_THROTTLE_MAX_BYTES) || 32 * 1024 * 1024, // 32 MB Memory KV cap
    maxCasRetries: 5,
    /** Longest window or full-refill duration so NATS never evicts an active bucket early. */
    maxWindowMS: Math.max(
        ...Object.values(THROTTLE_RULES).map((r: ThrottleRule) =>
            Math.max(r.windowMS, Math.ceil(((r.burst ?? r.max) / r.max) * r.windowMS))
        )
    ),
    rules: THROTTLE_RULES
});
