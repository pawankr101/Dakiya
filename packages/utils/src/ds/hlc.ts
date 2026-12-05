import { Chrono } from "../chrono";
import { Exception } from "../errors";
import { Guards } from "../guards";
import { getShortId } from "../tools";

type HLC = Hlc | string;

export class Hlc {
    /*************************** Static Members: Start *******************************/
    /** Random Hash for Private Constructor */
    static readonly #staticHash: string = /* @__PURE__ */ getShortId();

    /** Reserved Client ID for lower bounds HLCs */
    static readonly #reservedClientId: string = "000000000000000";

    /** Strict format: `<9 ts>-<4 counter>-<15 clientId>`, all lowercase base-36 */
    static readonly #hlcRegex: RegExp = /^[0-9a-z]{9}-[0-9a-z]{4}-[0-9a-z]{15}$/;

    /** Valid client ID format */
    static readonly #clientIdRegex: RegExp = /^[0-9a-z]{15}$/;

    /** Maximum value for a 9-character base-36 string ('zzzzzzzzz') */
    static readonly #maxTimestamp: number = 36 ** 9 - 1;

    /** Maximum value for a 4-character base-36 string ('zzzz' = 1,679,615) */
    static readonly #maxCounter: number = 36 ** 4 - 1;

    /** Current Client ID for HLC Generation */
    static #currentClientId: string | undefined;

    /** Timestamp Offset for HLC Generation */
    static #timestampOffset: number = 0;

    /** Maximum Offset Tolerance for HLC Generation (also bounds remote drift) */
    static #maxOffsetTolerance: number = 1000 * 60 * 60 * 24; // 24 hours in milliseconds

    /** Last Timestamp for HLC Generation */
	static #lastTimestamp: number = 0;

	/** Counter for HLC Generation */
	static #counter: number = 0;

    /**************************** Static Members: End ********************************/

    /************************** Instance Members: Start ******************************/

    #ts: number = 0;
    #ct: number = 0;
    #cId: string = '';

    get timestamp(): number {
        return this.#ts;
    }

    get counter(): number {
        return this.#ct;
    }

    get clientId(): string {
        return this.#cId;
    }

    /*************************** Instance Members: End *******************************/

    /************************** Instance Methods: Start ******************************/

    private constructor(privateHash: string) {
        if (privateHash !== Hlc.#staticHash) {
            throw new Exception('Hlc constructor is private. Use Hlc.generate() to create an instance.');
        }
    }

    /**
     * Returns a string representation of the HLC.
     * @note:
     * * String format Used: `<9 char timestamp in base-36>-<4 char counter in base-36>-<15 char clientId>`.
     */
    toString(): string {
        const t36 = this.#ts.toString(36).padStart(9, '0');
        const c36 = this.#ct.toString(36).padStart(4, '0');

        return `${t36}-${c36}-${this.#cId}`;
    }

    /*************************** Instance Methods: End *******************************/

    /************************** Static Methods: Start ******************************/

    static setTimestampOffset(offset: number): void {
        if (!Number.isFinite(offset)) {
            throw new Exception(`Timestamp offset must be a finite number. Received: ${offset}`, { code: 'HLC_INVALID_OFFSET' });
        }
        const rounded = Math.trunc(offset);
        if (Math.abs(rounded) > Hlc.#maxOffsetTolerance) {
            throw new Exception(`Timestamp offset exceeds maximum tolerance of ${Hlc.#maxOffsetTolerance} milliseconds.`, { code: 'ERR_DEVICE_TIME_INACCURATE' });
        }
        Hlc.#timestampOffset = rounded;
    }

    static now() {
        return Chrono.now() + Hlc.#timestampOffset;
    }

    static #requireClientId(): string {
        const id = Hlc.#currentClientId;
        if (!id) {
            throw new Exception('Hlc is not initialized. Call Hlc.init() first.', { code: 'HLC_NOT_INITIALIZED' });
        }
        return id;
    }

    static #assertTimestampInRange(ts: number): void {
        if (ts > Hlc.#maxTimestamp) {
            throw new Exception(`HLC timestamp ${ts} exceeds the maximum encodable value.`, { code: 'HLC_TIMESTAMP_OVERFLOW' });
        }
    }

    static #buildFromHlcString(hlcString: string): Hlc {
        if (!Guards.isString(hlcString) || !Hlc.#hlcRegex.test(hlcString)) {
            throw new Exception(`Invalid HLC string: '${hlcString}'`, { code: 'HLC_INVALID_STRING' });
        }
        const hlc = new Hlc(Hlc.#staticHash);
        hlc.#ts = Number.parseInt(hlcString.slice(0, 9), 36);
        hlc.#ct = Number.parseInt(hlcString.slice(10, 14), 36);
        hlc.#cId = hlcString.slice(15);
        return hlc;
    }

    static #buildFromComponents(ts: number, ct: number, cId: string): Hlc {
        const hlc = new Hlc(Hlc.#staticHash);
        hlc.#ts = ts;
        hlc.#ct = ct;
        hlc.#cId = cId;
        return hlc;
    }

    static #getUpdatedHlc(hlc: HLC, now: number, clientId: string): Hlc {
        const remote = Guards.isString(hlc) ? Hlc.#buildFromHlcString(hlc) : hlc;

        // Check for remote drift beyond the maximum offset tolerance
        if (remote.timestamp - now > Hlc.#maxOffsetTolerance) {
            throw new Exception(
                `Remote HLC is ${remote.timestamp - now}ms ahead, exceeding tolerance of ${Hlc.#maxOffsetTolerance}ms.`,
                { code: 'HLC_REMOTE_DRIFT' }
            );
        }

        let ts = Math.max(now, Hlc.#lastTimestamp, remote.timestamp);
        let ct = 0;

        if (ts === Hlc.#lastTimestamp && ts === remote.timestamp) {
            ct = Math.max(Hlc.#counter, remote.counter) + 1;
        } else if (ts === Hlc.#lastTimestamp) {
            ct = Hlc.#counter + 1;
        } else if (ts === remote.timestamp) {
            ct = remote.counter + 1;
        }

        // Counter overflow: roll into the next millisecond.
        if (ct > Hlc.#maxCounter) {
            ts++;
            ct = 0;
        }
        Hlc.#assertTimestampInRange(ts);

        Hlc.#lastTimestamp = ts;
        Hlc.#counter = ct;

        return Hlc.#buildFromComponents(ts, ct, clientId);
    }

    static #getNewHlc(now: number, clientId: string): Hlc {
        let ts = Hlc.#lastTimestamp;
        let ct = Hlc.#counter;

        if (now > ts) {
            ts = now;
            ct = 0;
        } else {
            ct++;
            // Counter overflow: roll into the next millisecond.
            if (ct > Hlc.#maxCounter) {
                ts++;
                ct = 0;
            }
        }
        Hlc.#assertTimestampInRange(ts);

        Hlc.#lastTimestamp = ts;
        Hlc.#counter = ct;

        return Hlc.#buildFromComponents(ts, ct, clientId);
    }

    /**
     * Returns the lowest possible HLC for a given epoch timestamp (counter = 0, min clientId).
     * Useful for range queries and sync boundaries without mutating the local HLC clock.
     */
    static lowerBound(timestamp: number): Hlc {
        if (!Number.isFinite(timestamp)) {
            throw new Exception('Timestamp must be a finite number.', { code: 'HLC_INVALID_TIMESTAMP' });
        }
        const clampedTs = Math.min(Hlc.#maxTimestamp, Math.max(0, Math.trunc(timestamp)));
        return Hlc.#buildFromComponents(clampedTs, 0, Hlc.#reservedClientId);
    }

    static parseHlcString(hlcString: string): Hlc {
        return Hlc.#buildFromHlcString(hlcString);
    }

    static generate(hlc?: HLC): Hlc {
        const clientId = Hlc.#requireClientId();
        const now = Hlc.now();
        return hlc ? Hlc.#getUpdatedHlc(hlc, now, clientId) : Hlc.#getNewHlc(now, clientId);
    }

    static init = /* @__PURE__ */ (() => {
        let initialized = false;

        return (clientId: string, maxOffsetTolerance?: number, initialState?: { timestampOffset?: number, lastTimestamp?: number, lastCounter?: number }): void => {
            if (initialized) {
                throw new Exception('Hlc has already been initialized. Initialization can only be done once.', {
                    code: 'HLC_INITIALIZATION_ERROR'
                });
            }

            if (!Guards.isString(clientId) || !Hlc.#clientIdRegex.test(clientId)) {
                throw new Exception(`Client ID must be a 15-character lowercase alpha-numeric base-36 string. Received: '${clientId}'`, {
                    code: 'HLC_INVALID_CLIENT_ID'
                });
            }
            if (clientId === Hlc.#reservedClientId) {
                throw new Exception(`Client ID '${Hlc.#reservedClientId}' is reserved for lower bound HLCs.`, {
                    code: 'HLC_RESERVED_CLIENT_ID'
                });
            }

            const tolerance = maxOffsetTolerance ?? Hlc.#maxOffsetTolerance;
            if (!Number.isFinite(tolerance) || tolerance < 0) {
                throw new Exception(`maxOffsetTolerance must be a finite non-negative number. Received: ${tolerance}`, {
                    code: 'HLC_INITIALIZATION_ERROR'
                });
            }

            const { timestampOffset = 0, lastTimestamp = 0, lastCounter = 0 } = initialState ?? {};
            if (!Number.isFinite(timestampOffset)) {
                throw new Exception(`timestampOffset must be a finite number. Received: ${timestampOffset}`, {
                    code: 'HLC_INITIALIZATION_ERROR'
                });
            }
            const offset = Math.trunc(timestampOffset);
            if (Math.abs(offset) > tolerance) {
                throw new Exception(`Timestamp offset exceeds maximum tolerance of ${tolerance} milliseconds.`, {
                    code: 'ERR_DEVICE_TIME_INACCURATE'
                });
            }
            if (!Number.isSafeInteger(lastTimestamp) || lastTimestamp < 0 || lastTimestamp > Hlc.#maxTimestamp) {
                throw new Exception(`lastTimestamp out of valid range. Received: ${lastTimestamp}`, {
                    code: 'HLC_INITIALIZATION_ERROR'
                });
            }
            if (!Number.isInteger(lastCounter) || lastCounter < 0 || lastCounter > Hlc.#maxCounter) {
                throw new Exception(`lastCounter out of valid range. Received: ${lastCounter}`, {
                    code: 'HLC_INITIALIZATION_ERROR'
                });
            }

            Hlc.#currentClientId = clientId;
            Hlc.#maxOffsetTolerance = tolerance;
            Hlc.#timestampOffset = offset;
            Hlc.#lastTimestamp = lastTimestamp;
            Hlc.#counter = lastCounter;

            initialized = true;
        }
    })();

    /*************************** Static Methods: End *******************************/
}
