import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import { Exception, Guards } from '@dakiya/utils';
import { THROTTLE } from '../config';
import type { ThrottleKeyBy, ThrottleResult, ThrottleRule } from '../types';
import { type Nats, NatsStore, StorageType } from './nats';

type TokenBucket = [tokens: number, lastRefill: number];

export interface Throttler {
    /**
     * Initializes the Throttler Memory KV bucket.
     * Safe to call concurrently; no-op if already initialized and connected.
     */
    init(nats: Nats): Promise<void>;

    /**
     * Consumes 1 token for the given identifier under the specified rule.
     * Fails open by default on NATS outages, or throws `DAKIYA_THROTTLER_UNAVAILABLE` when `rule.failClosed` is true.
     */
    consume(identifier: string, rule: ThrottleRule): Promise<ThrottleResult>;

    /**
     * Clears a single throttle bucket (e.g., resetting `authLoginIdentifier` after a valid login).
     * Best-effort: returns `false` without throwing on transient storage errors.
     */
    clear(identifier: string, rule: ThrottleRule): Promise<boolean>;

    /**
     * Destroys and recreates the underlying Memory KV bucket, clearing all active windows.
     */
    reset(): Promise<boolean>;
}

/**
 * Normalizes client IPs to prevent IPv4-mapped mismatches and IPv6 /64 rotation floods:
 * - IPv4-mapped IPv6 (`::ffff:192.168.1.5` or `::ffff:c0a8:0105`) -> `192.168.1.5`
 * - Native IPv6 (`2001:db8:85a3::8a2e:370:7334`) -> `2001:0db8:85a3:0000::/64`
 */
const normalizeIp = (raw: string): string => {
    const zoneIdx = raw.indexOf('%');
    const clean = (zoneIdx === -1 ? raw : raw.slice(0, zoneIdx)).trim().toLowerCase();
    const version = isIP(clean);
    if (version === 4 || version === 0) return clean;

    // Expand embedded dotted IPv4 tail (e.g., ::ffff:192.168.1.5) into two 16-bit hex groups
    let addr = clean;
    if (addr.includes('.')) {
        const lastColon = addr.lastIndexOf(':');
        const octets = addr.slice(lastColon + 1).split('.').map(Number);
        const hi = ((octets[0] << 8) | octets[1]).toString(16);
        const lo = ((octets[2] << 8) | octets[3]).toString(16);
        addr = `${addr.slice(0, lastColon)}:${hi}:${lo}`;
    }

    let groups: string[];
    const doubleColon = addr.indexOf('::');
    if (doubleColon !== -1) {
        const left = addr.slice(0, doubleColon).split(':').filter(Boolean);
        const right = addr.slice(doubleColon + 2).split(':').filter(Boolean);
        const missing = 8 - (left.length + right.length);
        groups = [...left, ...Array<string>(missing).fill('0'), ...right];
    } else {
        groups = addr.split(':');
    }

    const padded = groups.map((g) => g.padStart(4, '0'));

    // Unwrap IPv4-mapped IPv6 (0000:0000:0000:0000:0000:ffff:xxxx:yyyy)
    if (
        padded[0] === '0000' &&
        padded[1] === '0000' &&
        padded[2] === '0000' &&
        padded[3] === '0000' &&
        padded[4] === '0000' &&
        padded[5] === 'ffff'
    ) {
        const hi = Number.parseInt(padded[6], 16);
        const lo = Number.parseInt(padded[7], 16);
        return `${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`;
    }

    return `${padded[0]}:${padded[1]}:${padded[2]}:${padded[3]}::/64`;
};

const normalizeCallerKey = (raw: string, keyBy: ThrottleKeyBy): string => {
    switch (keyBy) {
        case 'ip':
            return normalizeIp(raw);
        case 'identifier':
            return raw.trim().toLowerCase();
        case 'user':
            return raw.trim();
    }
};

/** SHA-256 produces a fixed 64-char hex key, safely encoding colons, slashes, and arbitrary identifiers. */
const hashKey = (scope: string, identifier: string, keyBy: ThrottleKeyBy): string => {
    const normalized = normalizeCallerKey(identifier, keyBy);
    return createHash('sha256').update(`${scope}:${normalized}`).digest('hex');
};

export const Throttler: Throttler = (() => {
    let nats: Nats | undefined;
    let store: NatsStore | undefined;
    let initPromise: Promise<void> | undefined;
    let resetPromise: Promise<boolean> | undefined;

    const Throttler: Throttler = Object.create(null);

    const buildStore = async (n: Nats): Promise<void> => {
        if (!n) {
            throw new Exception('NATS client is not provided. Please provide a valid NATS client instance.', {
                code: 'DAKIYA_THROTTLER_ERROR'
            });
        }
        if (!n.isConnected()) {
            throw new Exception('NATS client is not connected. Please establish a connection before initializing Throttler.', {
                code: 'DAKIYA_THROTTLER_ERROR'
            });
        }
        try {
            const s = await NatsStore.build(n, {
                bucket: THROTTLE.database,
                storage: StorageType.Memory,
                ttl: THROTTLE.maxWindowMS,
                maxBytes: THROTTLE.maxBytes
            });
            store = s;
            nats = n;
        } catch (error) {
            throw new Exception('Failed to create KV store for Throttler.', {
                cause: error as Error,
                code: 'DAKIYA_THROTTLER_ERROR'
            });
        }
    };

    Throttler.init = (n: Nats) => {
        if (resetPromise) return resetPromise.then(() => undefined);
        if (initPromise) return initPromise;
        if (store && nats?.isConnected()) return Promise.resolve();

        initPromise = buildStore(n).finally(() => {
            initPromise = undefined;
        });
        return initPromise;
    };

    Throttler.consume = async (identifier: string, rule: ThrottleRule): Promise<ThrottleResult> => {
        if (!Guards.isString(identifier) || identifier.trim().length === 0) {
            throw new Exception('Throttler requires a non-empty identifier.', {
                code: 'DAKIYA_THROTTLER_ERROR'
            });
        }

        const capacity = rule.burst ?? rule.max;
        const refillRate = rule.max / rule.windowMS;

        const failOpen: ThrottleResult = {
            allowed: true,
            limit: capacity,
            remaining: capacity,
            retryAfterMS: 0
        };

        const handleUnavailable = (reason: string, cause?: Error): ThrottleResult => {
            const err = new Exception(reason, { cause, code: 'DAKIYA_THROTTLER_UNAVAILABLE' });
            console.error(err);
            if (rule.failClosed) throw err;
            return failOpen;
        };

        if (!store) {
            return handleUnavailable('Throttler is not initialized.');
        }

        const key = hashKey(rule.scope, identifier, rule.keyBy);

        try {
            for (let attempt = 0; attempt < THROTTLE.maxCasRetries; attempt++) {
                const entry = await store.getEntry<TokenBucket>(key);
                const now = Date.now();

                const tokens = entry.value !== null
                    ? Math.min(capacity, entry.value[0] + Math.max(0, now - entry.value[1]) * refillRate)
                    : capacity;

                // Zero-write denial under flood
                if (tokens < 1) {
                    return {
                        allowed: false,
                        limit: capacity,
                        remaining: 0,
                        retryAfterMS: Math.ceil((1 - tokens) / refillRate)
                    };
                }

                const nextTokens = tokens - 1;
                const updated = await store.update<TokenBucket>(key, [nextTokens, now], entry.revision);

                if (updated) {
                    return {
                        allowed: true,
                        limit: capacity,
                        remaining: Math.floor(nextTokens),
                        retryAfterMS: 0
                    };
                }
            }

            return handleUnavailable(`CAS retries exhausted for scope "${rule.scope}".`);
        } catch (error) {
            if (error instanceof Exception && error.code === 'DAKIYA_THROTTLER_UNAVAILABLE') throw error;
            return handleUnavailable(`Throttler storage failure for scope "${rule.scope}".`, error as Error);
        }
    };

    Throttler.clear = async (identifier: string, rule: ThrottleRule): Promise<boolean> => {
        if (!store || !Guards.isString(identifier) || identifier.trim().length === 0) return false;

        try {
            await store.delete(hashKey(rule.scope, identifier, rule.keyBy));
            return true;
        } catch (error) {
            console.error(Exception.from(error as Error, { code: 'DAKIYA_THROTTLER_ERROR' }));
            return false;
        }
    };

    Throttler.reset = () => {
        if (resetPromise) return resetPromise;
        resetPromise = (async () => {
            if (initPromise) await initPromise.catch(() => {});
            if (!nats) {
                throw new Exception('Throttler is not initialized. Call Throttler.init() first.', {
                    code: 'DAKIYA_THROTTLER_ERROR'
                });
            }
            try {
                if (store) {
                    await store.destroy();
                    store = undefined;
                }
                await buildStore(nats);
                return true;
            } catch (error) {
                throw Exception.from(error as Error, { code: 'DAKIYA_THROTTLER_ERROR' });
            }
        })().finally(() => {
            resetPromise = undefined;
        });
        return resetPromise;
    };

    return Object.freeze(Throttler);
})();
