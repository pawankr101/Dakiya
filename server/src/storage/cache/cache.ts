import { Exception, Guards } from "@dakiya/utils";
import { jetstream, StorageType } from "@nats-io/jetstream";
import { type KV, Kvm } from "@nats-io/kv";
import type { NatsConnection } from "@nats-io/transport-node";
import { CACHE } from "../../config";
import type { Nats } from "../../services";

export interface CacheSetOptions {
    /**
     * The maximum age of the value in seconds.
     * @description Maximum age (maxAge) determines how long the value will be stored in the cache before it is considered expired and eligible for removal. The behavior of maxAge is as follows:
     * * If set to 0, the value will be expired after Cache.maxTTL seconds (default behavior).
     * * If set to a value greater than 0, the value will be expired after the specified number of seconds.
     * * If set to a value greater than Cache.maxTTL, the value will be expired after Cache.maxTTL seconds.
     * * The maxAge is capped to CACHE.maxTTL to prevent excessive memory usage and ensure that the cache does not grow indefinitely.
     * @default 0
     */
    maxAge?: number;
    /**
     * Indicates whether the key's TTL should be refreshed on access.
     * @description The autoRefresh feature is implemented by re-setting the key with the same value and maxAge when it is accessed after half of its TTL has elapsed.
     * This means that the key's value will remain unchanged, but its expiration time will be extended.
     * @default false
     */
    autoRefresh?: boolean;
}

export interface Cache {

    /**
    * Initializes the cache connection. Must be called before using any other methods.
    * If the connection is already established, it will do nothing.
    * @param nats The NATS client instance to use for cache operations.
    */
    init(nats: Nats): Promise<void>;

    /**
    * Retrieves a value from the cache.
    * @param key The key to retrieve.
    * @returns A promise resolving to the value if found, or null if not found.
    */
    get(key: string): Promise<string | null>;

    /**
    * Sets a value in the cache.
    * @param key The key to set.
    * @param value The value to set.
    * @param options Optional settings for the cache entry, including maxAge and autoRefresh.
    * @returns A promise resolving to true if the value was set successfully, or false otherwise.
    */
    set(key: string, value: string, options?: CacheSetOptions): Promise<boolean>;

    /**
    * Retrieves a value from the cache and parses it as JSON.
    * @param key The key to retrieve.
    * @returns A promise resolving to the parsed value if found, or null if not found.
    * @note Use {@link get} if you want to retrieve the raw string value instead of parsing it as JSON.
    */
    getData<T>(key: string): Promise<T | null>;

    /**
    * Sets a value in the cache after serializing it to JSON.
    * @param key The key to set.
    * @param value The value to set.
    * @param options Optional settings for the cache entry, including maxAge and autoRefresh.
    * @returns A promise resolving to true if the value was set successfully, or false otherwise.
    * @note Use {@link set} if you want to set a raw string value instead of serializing it to JSON.
    */
    setData<T>(key: string, value: T, options?: CacheSetOptions): Promise<boolean>;

    /**
    * Checks if a key exists in the cache.
    * @param key The key to check.
    * @returns A promise resolving to true if the key exists, or false otherwise.
    */
    exists(key: string): Promise<boolean>;

    /**
    * Deletes a key from the cache.
    * @param key The key to delete.
    * @returns A promise resolving to true if the key was deleted successfully, or false otherwise.
    */
    del(key: string): Promise<boolean>;

    /**
    * Resets the cache by deleting all keys. Use with caution as this will remove all cached data.
    * @returns A promise resolving to true if the cache was reset successfully, or false otherwise.
    */
    reset(): Promise<boolean>;
}

const createStore = (nc: NatsConnection) => {
    const km = new Kvm(jetstream(nc));
    return km.create(CACHE.database, {
        history: 1, // Only keep the latest value for a key
        storage: StorageType.File,
        ttl: CACHE.maxTTL * 1000
    });
};

const hasKey = async (store: KV, key: string): Promise<boolean> => {
    try {
        const entry = await store.get(key);
        if (!entry || entry.operation === 'DEL' || entry.operation === 'PURGE') return false;

        const [e] = entry.json<[e: number]>();
        if (e > 0 && (Date.now() - entry.created.getTime()) > (e * 1000)) {
            store.delete(entry.key).catch((err: Error) => {
                console.error(Exception.from(err, { code: 'DAKIYA_CACHE_ERROR' }));
            });
            return false;
        }
        return true;
    } catch (error) {
        console.error(Exception.from(error as Error, { code: 'DAKIYA_CACHE_ERROR' }));
        return false;
    }
};

const getKey = async <T=string>(store: KV, key: string) => {
    try {
        const entry = await store.get(key);
        if (!entry || entry.operation === 'DEL' || entry.operation === 'PURGE') return null;

         // wrapped payloads: [e: number, v: T, r?: 1] where e is maxAge in seconds. We need to handle TTL expiry manually since NATS KV doesn't support per-key TTL
         // r is optional and indicates whether the key should be auto-refreshed on access. If r is present, we will refresh the key's TTL by re-setting it with the same value and maxAge.
        const [e, v, r] = entry.json<[e: number, v: T, r?: 1]>();
        const elapsedMs = Date.now() - entry.created.getTime();
        const ttlMs = e * 1000;

        if(e>0) {
            if(elapsedMs > ttlMs) {
                // The key has expired, so we will delete it from the cache and return null.
                store.delete(entry.key).catch((err: Error) => {
                    console.error(Exception.from(err, { code: 'DAKIYA_CACHE_ERROR' }));
                });
                return null;
            }
            if(r === 1 && elapsedMs > ttlMs / 2) {
                // Refresh the key's TTL by re-setting it with the same value and maxAge
                store.update(entry.key, JSON.stringify([e, v, 1]), entry.revision).catch((err: { api_error?: { err_code?: number | string } }) => {
                    const ec = err?.api_error?.err_code
                    if (ec && (ec === 10071 || ec === '10071')) return; // benign concurrent update/delete
                    console.error(Exception.from(err as Error, { code: 'DAKIYA_CACHE_ERROR' }));
                });
            }
        }

        return v ?? null;
    } catch (error) {
        console.error(Exception.from(error as Error, { code: 'DAKIYA_CACHE_ERROR' }));
        return null;
    }
};

const setKey = async <T=string>(store: KV, key: string, value: T, maxAge: number, autoRefresh: boolean) => {
    try {
        const e = maxAge <= 0 ? CACHE.maxTTL : Math.min(maxAge, CACHE.maxTTL); // enforce max TTL limit
        const payload = autoRefresh ? [e, value, 1] : [e, value]; // wrapping value with its maxAge to handle TTL expiry manually since NATS KV doesn't support per-key TTL
        await store.put(key, JSON.stringify(payload));
        return true;
    } catch (error) {
        console.error(Exception.from(error as Error, { code: 'DAKIYA_CACHE_ERROR' }));
        return false;
    }
};

const deleteKey = async (store: KV, key: string) => {
    try {
        await store.delete(key);
        return true;
    } catch (error) {
        console.error(Exception.from(error as Error, { code: 'DAKIYA_CACHE_ERROR' }));
        return false;
    }
};

export const Cache: Cache = (() => {
    let nats: Nats;
    let kvStore: KV | undefined;

    const Cache: Cache = Object.create(null);

    const buildStore = async (n: Nats) => {
        if(!n.isConnected()) throw new Exception('NATS client is not connected. Please establish a connection before initializing cache.', { code: 'DAKIYA_CACHE_ERROR' });
        try {
            const kv = await createStore(n.nc);
            kvStore = kv; nats = n;
        } catch (error) {
            throw new Exception('Failed to create KV store for cache.', { cause: error as Error, code: 'DAKIYA_CACHE_ERROR' });
        }
    }

    Cache.init = (() => {
        let initPromise: Promise<void> | undefined;
        return (n: Nats) => {
            if(!initPromise) {
                if (kvStore && nats.isConnected()) return Promise.resolve();
                initPromise = buildStore(n).finally(() => {
                    initPromise = undefined;
                });
            }
            return initPromise;
        };
    })();

    Cache.get = async (key: string) => {
        if(kvStore && nats.isConnected()) return getKey(kvStore, key);
        throw new Exception('NATS Disconnected or KV store is not established', { code: 'DAKIYA_CACHE_ERROR' });
    }

    Cache.set = async (key: string, value: string, options?: CacheSetOptions) => {
        if(kvStore && nats.isConnected()) {
            if(!Guards.isString(key) || !Guards.isString(value)) throw new Exception('Invalid key or value. Key and value must be strings.', { code: 'DAKIYA_CACHE_ERROR' });
            const { maxAge = 0, autoRefresh = false } = options ?? {};
            if(!Guards.isNumber(maxAge) || (maxAge < 0)) throw new Exception('Invalid maxAge. maxAge must be a non-negative number.', { code: 'DAKIYA_CACHE_ERROR' });
            return setKey(kvStore, key, value, maxAge, autoRefresh);
        }
        throw new Exception('NATS Disconnected or KV store is not established', { code: 'DAKIYA_CACHE_ERROR' });
    }

    Cache.getData = async <T=unknown>(key: string) => {
        if(kvStore && nats.isConnected()) return getKey<T>(kvStore, key);
        throw new Exception('NATS Disconnected or KV store is not established', { code: 'DAKIYA_CACHE_ERROR' });
    }

    Cache.setData = async <T=unknown>(key: string, value: T, options?: CacheSetOptions) => {
        if(kvStore && nats.isConnected()) {
            if(!Guards.isString(key) || Guards.isUndefinedOrNull(value)) throw new Exception('Invalid key or value. Key must be a string and value cannot be null or undefined.', { code: 'DAKIYA_CACHE_ERROR' });
            const { maxAge = 0, autoRefresh = false } = options ?? {};
            if(!Guards.isNumber(maxAge) || (maxAge < 0)) throw new Exception('Invalid maxAge. maxAge must be a non-negative number.', { code: 'DAKIYA_CACHE_ERROR' });
            return setKey(kvStore, key, value, maxAge, autoRefresh);
        }
        throw new Exception('NATS Disconnected or KV store is not established', { code: 'DAKIYA_CACHE_ERROR' });
    }

    Cache.exists = async (key: string) => {
        if(kvStore && nats.isConnected()) {
            if(!Guards.isString(key)) return false;
            return hasKey(kvStore, key);
        }
        throw new Exception('NATS Disconnected or KV store is not established', { code: 'DAKIYA_CACHE_ERROR' });
    }

    Cache.del = async (key: string) => {
        if (kvStore && nats.isConnected()) {
            if(!Guards.isString(key)) throw new Exception('Invalid key. Key must be a string.', { code: 'DAKIYA_CACHE_ERROR' });
            return deleteKey(kvStore, key);
        }
        throw new Exception('NATS Disconnected or KV store is not established', { code: 'DAKIYA_CACHE_ERROR' });
    }

    Cache.reset = async () => {
        if (kvStore && nats.isConnected()) {
            try {
                await kvStore.destroy();
                kvStore = undefined;
                kvStore = await createStore(nats.nc);
                return true;
            } catch (error) {
                console.error(Exception.from(error as Error, { code: 'DAKIYA_CACHE_ERROR' }));
                return false;
            }
        }
        throw new Exception('NATS Disconnected or KV store is not established', { code: 'DAKIYA_CACHE_ERROR' });
    }

    return Object.freeze(Cache);
})();
