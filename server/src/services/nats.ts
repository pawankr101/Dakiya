import { Exception, Guards, getUuid } from '@dakiya/utils';
import { jetstream, type StorageType } from "@nats-io/jetstream";
import { type KV, Kvm } from "@nats-io/kv";
import { connect, type NatsConnection } from '@nats-io/transport-node';
import { NATS } from "../config";

export { StorageType } from "@nats-io/jetstream";

export interface Nats {
    /**
     * Initializes the NATS connection. Must be called before using any other methods.
     * If the connection is already established, it will do nothing.
     */
    init(): Promise<void>;

    /**
     * Pings the NATS server to check if the connection is alive.
     * @returns A promise resolving to true if the connection is alive, or false otherwise.
     */
    ping(): Promise<boolean>;

    /**
     * Gets the NATS connection instance. Throws an error if the connection is not established.
     * @returns The NATS connection instance.
     * @throws {Exception} If the NATS connection is not established.
     */
    get nc(): NatsConnection;

    /**
     * Checks if the NATS connection is currently established and not closed.
     * @returns True if the connection is established and open, false otherwise.
     */
    isConnected(): boolean;

    /**
     * Closes the NATS connection.
     * @returns A promise resolving when the connection is closed.
     */
    close(): Promise<void>;
}

const createNatsConnection = (): Promise<NatsConnection> => {
    return connect({
        name: NATS.connectionName,
        servers: `nats://${NATS.host}:${NATS.port}`,
        user: NATS.user,
        pass: NATS.password,
        reconnect: true,
        maxReconnectAttempts: -1,
        reconnectTimeWait: 2000,
        pingInterval: 10000,
        maxPingOut: 3,
        timeout: 5000
    });
};

const pingNats = async (connection: NatsConnection): Promise<boolean> => {
    if(connection.isClosed()) return false;
    let timer: NodeJS.Timeout | undefined;
    const flushPromise = connection.flush();
    flushPromise.catch(() => {}); // prevents unhandledRejection if timeout wins, without masking failure
    try {
        await Promise.race([
            flushPromise,
            new Promise((_, reject) => {
                timer = setTimeout(() => reject(new Error('NATS ping timeout')), 2000)
            })
        ]);
        return true;
    } catch {
        return false;
    } finally {
        clearTimeout(timer);
    }
};

const closeConnection = async (connection: NatsConnection): Promise<void> => {
    if (connection.isClosed() || connection.isDraining()) return;
    let timer: NodeJS.Timeout | undefined;
    const drainPromise = connection.drain();
    drainPromise.catch(() => {});
    try {
        await Promise.race([
            drainPromise,
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(new Error('NATS drain timeout')), 3000);
            })
        ]);
    } catch {
        if (!connection.isClosed()) await connection.close();
    } finally {
        clearTimeout(timer);
    }
};

export const Nats: Nats = (() => {
    const Nats: Nats = Object.create(null);
    let nc: NatsConnection | undefined;

    const buildConnection = async () => {
        let tempConnection: NatsConnection | undefined;
        try {
            tempConnection = await createNatsConnection();
            await tempConnection.flush();
            nc = tempConnection;
            nc.closed().then((error) => {
                if (error) console.error('[NATS] closed with error', error);
                else console.info('[NATS] connection closed');
            }).finally(() => {
                if (nc === tempConnection) {
                    nc = undefined;
                }
            });
        } catch (error) {
            if (tempConnection && !tempConnection.isClosed()) {
                try {
                    await tempConnection.close();
                } catch (err) {
                    throw Exception.from(new AggregateError([error, err], 'NATS connection failed and cleanup also failed'), { code: 'DAKIYA_NATS_ERROR' });
                }
            }
            throw Exception.from(error as Error, { code: 'DAKIYA_NATS_ERROR' });
        }
    }

    Nats.init = (() => {
        let initPromise: Promise<void> | undefined;
        return () => {
            if(!initPromise) {
                if (!nc || nc.isClosed()) {
                    initPromise = buildConnection().finally(() => {
                        initPromise = undefined;
                    });
                } else return Promise.resolve();
            }
            return initPromise;
        };
    })();

    Nats.ping = () => {
        if (nc) return pingNats(nc);
        return Promise.resolve(false);
    };

    Object.defineProperty(Nats, 'nc', {
        get() {
            if (nc) return nc;
            throw new Exception('NATS connection is not established', { code: 'DAKIYA_NATS_ERROR' });
        }
    });

    Nats.isConnected = () => {
        return !!nc && !nc.isClosed()&& !nc.isDraining();
    }

    Nats.close = () => {
        if (nc) return closeConnection(nc);
        return Promise.resolve();
    };

    return Object.freeze(Nats);
})();

export interface NatsStoreOptions {
    /** The name of the NATS KV bucket to use for this store. */
    bucket: string;

    /** The storage type for the NATS KV bucket. */
    storage: StorageType;

    /** Bucket-level default and upper-bound TTL in milliseconds */
    ttl: number;

    /** Optional maximum size of the bucket in bytes. If not specified, the bucket will have Nats server's global JetStream max_memory_store or max_file_store limit */
    maxBytes?: number;
}

export interface NatsStoreSetOptions {
    /** Per-key TTL in milliseconds (clamped to bucket ttl). 0 or omitted uses bucket default. */
    maxAgeMS?: number;

    /** Refreshes the key's TTL on read once half of maxAgeMS has elapsed. */
    autoRefresh?: boolean;
}

export interface NatsStoreEntry<T> {
    value: T | null;
    /** 0 if the key has never existed (or was evicted); > 0 if active, expired, or deleted. */
    revision: number;
    /** Effective TTL in ms (per-key maxAgeMS or bucket ttl), or 0 when value is null. */
    maxAgeMS: number;
    /** Whether sliding autoRefresh was enabled on this entry. */
    autoRefresh: boolean;
    /** Server-side creation timestamp in epoch ms, or null when value is null. */
    createdAt: number | null;
}

type StoreEnvelope<T> = [v: T] | [v: T, e: number] | [v: T, e: number, r: 1];

const assertValidKey = (key: string): void => {
    if (!Guards.isString(key) || key.length === 0) {
        throw new Exception('Invalid key. Key must be a non-empty string.', { code: 'DAKIYA_NATS_STORE_ERROR' });
    }
};

const isCompareAndSwapConflict = (error: unknown): boolean => {
    const code = (error as { api_error?: { err_code?: number | string } })?.api_error?.err_code;
    return code === 10071 || code === '10071';
};

export class NatsStore {
    /** A unique static hash used to enforce private constructor access. */
    static readonly #staticHash: string = getUuid();

    /** The NATS connection instance. */
    readonly #nats: Nats;

    /** The NATS KV store instance. */
    readonly #kv: KV;

    /** The name of the NATS KV bucket used for this store. */
    readonly #bucket: string;

    /** The maximum TTL (in milliseconds) allowed for keys in this store. */
    readonly #maxTTL: number;

    /** Indicates whether the NatsStore instance has been destroyed. */
    #destroyed = false;

    /**
     * ##### Creates a new instance of NatsStore.
     * This constructor is private and should not be called directly. Use the static `build` method to create an instance.
     * @param nats The NATS connection instance.
     * @param kv The NATS KV store instance.
     * @param bucket The name of the NATS KV bucket used for this store.
     * @param maxTTL The maximum TTL (in milliseconds) allowed for keys in this store.
     * @param privateHash A unique static hash used to enforce private constructor access.
     * @throws {Exception} If the constructor is called directly instead of using the `build` method.
     */
    private constructor(nats: Nats, kv: KV, bucket: string, maxTTL: number, privateHash: string) {
        if (privateHash !== NatsStore.#staticHash) {
            throw new Exception(
                "'NatsStore' constructor is private. Use 'NatsStore.build()' to create an instance.",
                { code: 'DAKIYA_NATS_STORE_ERROR' }
            );
        }
        this.#nats = nats;
        this.#kv = kv;
        this.#bucket = bucket;
        this.#maxTTL = maxTTL;
    }

    /**
     * ##### Builds a new instance of NatsStore.
     * @param nats The NATS connection instance.
     * @param options The options for creating the NatsStore instance.
     * @returns A promise that resolves to a new instance of NatsStore.
     * @throws {Exception} If the NATS connection is not established or if the KV bucket cannot be created.
     * @warning This method should be called after the NATS connection is initialized and connected.
     * @example
     * ```ts
     * const natsStore = await NatsStore.build(nats, {
     *   bucket: 'my-bucket',
     *   storage: StorageType.File,
     *   ttl: 60000, // 1 minute
     *   maxBytes: 1048576 // 1 MB (optional)
     * });
     * ```
     */
    static async build(nats: Nats, options: NatsStoreOptions): Promise<NatsStore> {
        if(!nats) throw new Exception('NATS connection instance is required.', { code: 'DAKIYA_NATS_STORE_ERROR' });
        const { bucket, storage, ttl, maxBytes } = options;
        if (!Guards.isString(bucket) || bucket.trim().length === 0) {
            throw new Exception('NatsStore requires a non-empty bucket name.', { code: 'DAKIYA_NATS_STORE_ERROR' });
        }
        if (!Guards.isNumber(ttl) || ttl <= 0) {
            throw new Exception('NatsStore requires a positive ttl.', { code: 'DAKIYA_NATS_STORE_ERROR' });
        }
        if (Guards.isDefined(maxBytes) && (!Guards.isNumber(maxBytes) || maxBytes <= 0)) {
            throw new Exception('NatsStore requires a positive maxBytes.', { code: 'DAKIYA_NATS_STORE_ERROR' });
        }
        if (!nats.isConnected()) {
            throw new Exception('NATS client is not connected.', { code: 'DAKIYA_NATS_STORE_ERROR' });
        }

        try {
            const km = new Kvm(jetstream(nats.nc));
            const kv = await km.create(bucket, {
                history: 1, // Only keep the latest value for a key
                storage: storage,
                ttl: ttl,
                ...(Guards.isNumber(maxBytes) && { max_bytes: maxBytes })
            });
            return new NatsStore(nats, kv, bucket, ttl, NatsStore.#staticHash);
        } catch (error) {
            throw Exception.from(error as Error, { code: 'DAKIYA_NATS_STORE_ERROR' });
        }
    }

    /**
     * Gets the NATS KV store instance. Throws an error if the NATS connection is not established.
     * @returns The NATS KV store instance.
     * @throws {Exception} If the NATS connection is not established or if the KV bucket is unavailable.
     * @warning This property should not be accessed directly for key related operations.
     * Use the provided methods (has, get, set, delete) instead to ensure proper error handling and TTL management.
     */
    #getStore(): KV {
        if (this.#destroyed) {
            throw new Exception(
                `KV bucket "${this.#bucket}" has been destroyed.`,
                { code: 'DAKIYA_NATS_STORE_ERROR' }
            );
        }
        if (!this.#nats?.isConnected()) {
            throw new Exception(
                `NATS disconnected; KV bucket "${this.#bucket}" is unavailable.`,
                { code: 'DAKIYA_NATS_STORE_ERROR' }
            );
        }
        return this.#kv;
    }

    /**
     * ##### Checks if a key exists in the NATS KV store.
     * @param key The key to check for existence.
     * @returns A promise that resolves to true if the key exists and is valid, or false otherwise.
     * @throws {Exception} If there is an error accessing the NATS KV store.
     * @example
     * ```ts
     * const exists = await natsStore.has('my-key');
     * if (exists) {
     *   console.log('Key exists in the store.');
     * } else {
     *   console.log('Key does not exist or has expired.');
     * }
     * ```
     */
    async has(key: string): Promise<boolean> {
        assertValidKey(key);
        const store = this.#getStore();
        try {
            const entry = await store.get(key);
            if (!entry || entry.operation === 'DEL' || entry.operation === 'PURGE') return false;

            const [_, e] = entry.json<StoreEnvelope<unknown>>();

            if(e && (Date.now() - entry.created.getTime()) > e) {
                store.delete(key).catch((err: Error) => {
                    console.error(Exception.from(err, { code: 'DAKIYA_NATS_STORE_ERROR' }));
                });
                return false;
            }
            return true;
        } catch (error) {
            throw Exception.from(error as Error, { code: 'DAKIYA_NATS_STORE_ERROR' });
        }
    }

    /**
     * ##### Retrieves the value associated with a key from the NATS KV store.
     * @param key The key whose value is to be retrieved.
     * @returns A promise that resolves to the value associated with the key, or null if the key does not exist or has expired.
     * @throws {Exception} If there is an error accessing the NATS KV store.
     * @note This method triggers lazy deletion of expired keys and refreshes the TTL of autoRefresh keys.
     * @example
     * ```ts
     * const value = await natsStore.get<string>('my-key');
     * if (value !== null) {
     *   console.log('Retrieved value:', value);
     * } else {
     *   console.log('Key does not exist or has expired.');
     * }
     * ```
     */
    async get<T = string>(key: string): Promise<T | null> {
        assertValidKey(key);
        const store = this.#getStore();
        try {
            const entry = await store.get(key);
            if (!entry || entry.operation === 'DEL' || entry.operation === 'PURGE') return null;

            const [v, e, r] = entry.json<StoreEnvelope<T>>();

            if(e) {
                const elapsed = Date.now() - entry.created.getTime();

                if (elapsed > e) {
                    store.delete(key).catch((err: Error) => {
                        console.error(Exception.from(err, { code: 'DAKIYA_NATS_STORE_ERROR' }));
                    });
                    return null;
                }

                if (r === 1 && elapsed > e / 2) {
                    store.update(key, JSON.stringify([v, e, 1]), entry.revision).catch((err: unknown) => {
                        if (isCompareAndSwapConflict(err)) return; //  ignoring Conflict error, which means the key was updated by another process
                        console.error(Exception.from(err as Error, { code: 'DAKIYA_NATS_STORE_ERROR' }));
                    });
                }
            }
            return v;
        } catch (error) {
            throw Exception.from(error as Error, { code: 'DAKIYA_NATS_STORE_ERROR' });
        }
    }

    /**
     * ##### Retrieves the full entry associated with a key from the NATS KV store, including value, revision, maxAgeMS, autoRefresh, and createdAt.
     * @param key The key whose entry is to be retrieved.
     * @returns A promise that resolves to the full entry associated with the key, or an entry with null value if the key does not exist or has expired.
     * @throws {Exception} If there is an error accessing the NATS KV store.
     * @note this method does not trigger lazy deletion of expired keys, or refresh the TTL of autoRefresh keys. Use {@link get} if you want those behaviors.
     * @example
     * ```ts
     * const entry = await natsStore.getEntry<string>('my-key');
     * if (entry.value !== null) {
     *   console.log('Retrieved entry:', entry);
     * } else {
     *   console.log('Key does not exist or has expired.');
     * }
     * ```
     */
    async getEntry<T = string>(key: string): Promise<NatsStoreEntry<T>> {
        assertValidKey(key);
        const store = this.#getStore();
        try {
            const entry = await store.get(key);
            if (!entry) {
                return ({ value: null, revision: 0, maxAgeMS: 0, autoRefresh: false, createdAt: null });
            }
            const { operation, revision, created } = entry;

            if (operation === 'DEL' || operation === 'PURGE') {
                return ({ value: null, revision, maxAgeMS: 0, autoRefresh: false, createdAt: null });
            }

            const [v, e, r] = entry.json<StoreEnvelope<T>>();
            const createdAt = created.getTime();

            if (e && (Date.now() - createdAt) > e) {
                return ({ value: null, revision, maxAgeMS: 0, autoRefresh: false, createdAt: null });
            }

            return ({
                value: v,
                maxAgeMS: e ?? this.#maxTTL,
                autoRefresh: r === 1,
                revision, createdAt
            });
        } catch (error) {
            throw Exception.from(error as Error, { code: 'DAKIYA_NATS_STORE_ERROR' });
        }
    }

    #encodePayload<T>(value: T, options?: NatsStoreSetOptions): string {
        if (Guards.isUndefinedOrNull(value)) {
            throw new Exception('Invalid value. Value cannot be null or undefined.', {
                code: 'DAKIYA_NATS_STORE_ERROR'
            });
        }

        const { maxAgeMS = 0, autoRefresh = false } = options ?? {};
        if (!Guards.isNumber(maxAgeMS) || maxAgeMS < 0) {
            throw new Exception('Invalid maxAgeMS. maxAgeMS must be a non-negative number.', {
                code: 'DAKIYA_NATS_STORE_ERROR'
            });
        }

        const effectiveTtl = maxAgeMS > 0 && maxAgeMS < this.#maxTTL ? maxAgeMS : this.#maxTTL;
        const payload: StoreEnvelope<T> = autoRefresh
            ? [value, effectiveTtl, 1]
            : effectiveTtl < this.#maxTTL
                ? [value, effectiveTtl]
                : [value];

        return JSON.stringify(payload);
    }

    /**
     * ##### Sets the value associated with a key in the NATS KV store.
     * @param key The key whose value is to be set.
     * @param value The value to set for the key.
     * @param options Optional settings for the operation.
     * @returns A promise that resolves when the operation is complete.
     * @throws {Exception} If there is an error accessing the NATS KV store.
     * @example
     * ```ts
     * await natsStore.set('my-key', 'my-value');
     * await natsStore.set('my-key', 'my-value', { maxAgeMS: 60000, autoRefresh: true });
     * await natsStore.set('my-key', { foo: 'bar' }, { maxAgeMS: 30000 });
     * await natsStore.set('my-key', 42, { autoRefresh: true });
     * ```
     */
    async set<T = string>(key: string, value: T, options?: NatsStoreSetOptions): Promise<void> {
        assertValidKey(key);
        const payload = this.#encodePayload(value, options);
        const store = this.#getStore();
        try {
            await store.put(key, payload);
        } catch (error) {
            throw Exception.from(error as Error, { code: 'DAKIYA_NATS_STORE_ERROR' });
        }
    }

    /**
     * ##### Updates the value associated with a key in the NATS KV store.
     * Atomically creates or updates a key only if its current NATS revision matches `revision`.
     * Pass `revision = 0` to create a key that does not exist yet.
     * @param key The key to update.
     * @param value The new value to store.
     * @param revision The expected revision returned by `getEntry()` (0 if key does not exist).
     * @param options Optional per-key TTL (`maxAgeMS`) and `autoRefresh` settings.
     * @returns `true` if the write succeeded, or `false` on a revision conflict (`10071`).
     * @throws {Exception} On invalid arguments, disconnected/destroyed store, or non-conflict NATS errors.
     * @example
     * ```ts
     * const entry = await natsStore.getEntry<string>('my-key');
     * if (entry.value !== null) {
     *   const success = await natsStore.update('my-key', 'new-value', entry.revision, { maxAgeMS: 60000 });
     *   if (success) {
     *     console.log('Key updated successfully.');
     *   } else {
     *     console.log('Revision conflict. Key was updated by another process.');
     *   }
     * } else {
     *   console.log('Key does not exist or has expired.');
     * }
     * ```
     */
    async update<T = string>(key: string, value: T, revision: number, options?: NatsStoreSetOptions): Promise<boolean> {
        assertValidKey(key);
        if (!Guards.isNumber(revision) || !Number.isInteger(revision) || revision < 0) {
            throw new Exception('Invalid revision. Revision must be a non-negative integer.', {
                code: 'DAKIYA_NATS_STORE_ERROR'
            });
        }
        const payload = this.#encodePayload(value, options);
        const store = this.#getStore();

        try {
            if (revision === 0) {
                await store.create(key, payload);
            } else {
                await store.update(key, payload, revision);
            }
            return true;
        } catch (error) {
            if (isCompareAndSwapConflict(error)) return false;
            throw Exception.from(error as Error, { code: 'DAKIYA_NATS_STORE_ERROR' });
        }
    }

    /**
     * ##### Deletes a key from the NATS KV store.
     * @param key The key to delete.
     * @returns A promise that resolves when the operation is complete.
     * @throws {Exception} If there is an error accessing the NATS KV store.
     * @example
     * ```ts
     * await natsStore.delete('my-key');
     * ```
     */
    async delete(key: string): Promise<void> {
        assertValidKey(key);
        const store = this.#getStore();
        try {
            await store.delete(key);
        } catch (error) {
            throw Exception.from(error as Error, { code: 'DAKIYA_NATS_STORE_ERROR' });
        }
    }

    /**
     * Destroys the NatsStore instance and its associated KV bucket.
     * Idempotent: resolves to `true` if the bucket was destroyed or was already destroyed.
     * After calling this method, the NatsStore instance cannot be used again.
     * @method
     * @returns A promise that resolves to `true` once the bucket is destroyed (or already destroyed).
     * @throws {Exception} If there is an error destroying the KV bucket or if the NATS connection is not established.
     * @example
     * ```ts
     * await natsStore.destroy();
     * ```
     */
    destroy = (() => {
        let destroyPromise: Promise<boolean> | undefined;
        return (): Promise<boolean> => {
            if (destroyPromise) return destroyPromise;
            if (this.#destroyed) return Promise.resolve(true);

            if (!this.#nats.isConnected()) {
                return Promise.reject(
                    new Exception(
                        `NATS disconnected; KV bucket "${this.#bucket}" cannot be destroyed.`,
                        { code: 'DAKIYA_NATS_STORE_ERROR' }
                    )
                );
            }

            this.#destroyed = true;
            destroyPromise = this.#kv.destroy().catch((error) => {
                const code = (error as { api_error?: { err_code?: number | string } })?.api_error?.err_code;
                if (code === 10059 || code === '10059') return true; // already deleted on server
                this.#destroyed = false;
                throw Exception.from(error as Error, { code: 'DAKIYA_NATS_STORE_ERROR' });
            }).finally(() => {
                destroyPromise = undefined;
            });

            return destroyPromise;
        }
    })();
}
