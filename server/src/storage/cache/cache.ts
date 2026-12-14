import { Exception, Guards } from "@dakiya/utils";
import { CACHE } from "../../config";
import { type Nats, NatsStore, StorageType } from "../../services";

export interface CacheSetOptions {
    /**
     * The maximum age of the value in milliseconds.
     * @description Maximum age (maxAgeMS) determines how long the value will be stored in the cache before it is considered expired and eligible for removal.
     * The behavior of maxAgeMS is as follows:
     * * If set to 0, the value will be expired after Cache.maxTTL milliseconds (default behavior).
     * * If set to a value greater than 0, the value will be expired after the specified number of milliseconds.
     * * If set to a value greater than Cache.maxTTL, the value will be expired after Cache.maxTTL milliseconds.
     * * The maxAgeMS is capped to CACHE.maxTTL to prevent excessive memory usage and ensure that the cache does not grow indefinitely.
     * @default 0
     */
    maxAgeMS?: number;
    /**
     * Indicates whether the key's TTL should be refreshed on access.
     * @description The autoRefresh feature is implemented by re-setting the key with the same value and maxAgeMS when it is accessed after half of its TTL has elapsed.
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
    * @param options Optional settings for the cache entry, including maxAgeMS and autoRefresh.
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
    * @param options Optional settings for the cache entry, including maxAgeMS and autoRefresh.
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
    * Resets the cache by destroying the current store and creating a new one.
    * @returns A promise resolving to true if the cache was reset successfully.
    * @throws {Exception} If there is an error during the reset process or if the NATS client is not connected.
    */
    reset(): Promise<boolean>;
}

export const Cache: Cache = (() => {
    let nats: Nats;
    let store: NatsStore | undefined;

    const Cache: Cache = Object.create(null);

    const buildStore = async (n: Nats) => {
        if(!n) {
            throw new Exception('NATS client is not provided. Please provide a valid NATS client instance.', {
                code: 'DAKIYA_CACHE_ERROR'
            });
        }
        if(!n.isConnected()) {
            throw new Exception('NATS client is not connected. Please establish a connection before initializing cache.', {
                code: 'DAKIYA_CACHE_ERROR'
            });
        }
        try {
            const s = await NatsStore.build(n, {
                bucket: CACHE.database,
                storage: StorageType.File,
                ttl: CACHE.maxTtlMS
            });
            nats = n;
            store = s;
        } catch (error) {
            throw new Exception('Failed to create KV store for cache.', {
                cause: error as Error,
                code: 'DAKIYA_CACHE_ERROR'
            });
        }
    };

    const getStore = (): NatsStore => {
        if (!store) {
            throw new Exception('Cache is not initialized. Call Cache.init() first.', {
                code: 'DAKIYA_CACHE_ERROR'
            });
        }
        return store;
    };

    Cache.init = (() => {
        let initPromise: Promise<void> | undefined;
        return (n: Nats) => {
            if(!initPromise) {
                if (store && nats.isConnected()) return Promise.resolve();
                initPromise = buildStore(n).finally(() => {
                    initPromise = undefined;
                });
            }
            return initPromise;
        };
    })();

    Cache.get = async (key: string) => {
        try {
            const kvStore = getStore();
            return await kvStore.get(key);
        } catch (error) {
            console.error(Exception.from(error as Error, { code: 'DAKIYA_CACHE_ERROR' }));
            return null;
        }
    };

    Cache.set = async (key: string, value: string, options?: CacheSetOptions) => {
        try {
            if(!Guards.isString(value)) {
                throw new Exception('Invalid value. Value must be a string.', { code: 'DAKIYA_CACHE_ERROR' });
            }
            const kvStore = getStore();
            await kvStore.set(key, value, options);
            return true;
        } catch (error) {
            console.error(Exception.from(error as Error, { code: 'DAKIYA_CACHE_ERROR' }));
            return false;
        }
    };

    Cache.getData = async <T=unknown>(key: string) => {
        try {
            const kvStore = getStore();
            return await kvStore.get<T>(key);
        } catch (error) {
            console.error(Exception.from(error as Error, { code: 'DAKIYA_CACHE_ERROR' }));
            return null;
        }
    }

    Cache.setData = async <T=unknown>(key: string, value: T, options?: CacheSetOptions) => {
        try {
            const kvStore = getStore();
            await kvStore.set(key, value, options);
            return true;
        } catch (error) {
            console.error(Exception.from(error as Error, { code: 'DAKIYA_CACHE_ERROR' }));
            return false;
        }
    }

    Cache.exists = async (key: string) => {
        try {
            const kvStore = getStore();
            return await kvStore.has(key);
        } catch (error) {
            console.error(Exception.from(error as Error, { code: 'DAKIYA_CACHE_ERROR' }));
            return false;
        }
    }

    Cache.del = async (key: string) => {
        try {
            const kvStore = getStore();
            await kvStore.delete(key);
            return true;
        } catch (error) {
            console.error(Exception.from(error as Error, { code: 'DAKIYA_CACHE_ERROR' }));
            return false;
        }
    }

    Cache.reset = (() => {
        let resetPromise: Promise<boolean> | undefined;
        return () => {
            if (resetPromise) return resetPromise;
            resetPromise = (async () => {
                if (!nats) {
                    throw new Exception('Cache is not initialized. Call Cache.init() first.', {
                        code: 'DAKIYA_CACHE_ERROR'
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
                    throw Exception.from(error as Error, { code: 'DAKIYA_CACHE_ERROR' });
                }
            })().finally(() => {
                resetPromise = undefined;
            });
            return resetPromise;
        };
    })();

    return Object.freeze(Cache);
})();
