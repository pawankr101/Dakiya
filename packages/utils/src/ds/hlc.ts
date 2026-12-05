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

    /** Current Client ID for HLC Generation */
    static #currentClientId: string | undefined;

    /** Timestamp Offset for HLC Generation */
    static #timestampOffset: number = 0;

    /** Maximum Offset Tolerance for HLC Generation */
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
        if (Math.abs(offset) > Hlc.#maxOffsetTolerance) {
            throw new Exception(`Timestamp offset exceeds maximum tolerance of ${Hlc.#maxOffsetTolerance} milliseconds.`, { code: 'ERR_DEVICE_TIME_INACCURATE' });
        }
		Hlc.#timestampOffset = offset;
	}

	static now() {
	    return Chrono.now() + Hlc.#timestampOffset;
	}

    static #buildFromHlcString(hlcString: string): Hlc {
        const hlc = new Hlc(Hlc.#staticHash);
        if(hlcString.length === 30) {
            hlc.#ts = Number.parseInt(hlcString.slice(0, 9), 36);
            hlc.#ct = Number.parseInt(hlcString.slice(10, 14), 36);
            hlc.#cId = hlcString.slice(15);
        } else {
            const [t36, c36, cId] = hlcString.split('-');
            hlc.#ts = Number.parseInt(t36, 36);
            hlc.#ct = Number.parseInt(c36, 36);
            hlc.#cId = cId;
        }
        return hlc;
    }
    static #buildFromComponents(ts: number, ct: number, cId: string): Hlc {
        const hlc = new Hlc(Hlc.#staticHash);
        hlc.#ts = ts;
        hlc.#ct = ct;
        hlc.#cId = cId;
        return hlc;
    }
    static #getUpdatedHlc(hlc: HLC, now: number): Hlc {
        const remote = Guards.isString(hlc) ? Hlc.#buildFromHlcString(hlc) : hlc;
        const ts = Math.max(now, Hlc.#lastTimestamp, remote.timestamp);
        let ct = 0;

        if (ts === Hlc.#lastTimestamp && ts === remote.timestamp) {
            ct = Math.max(Hlc.#counter, remote.counter) + 1;
        } else if (ts === Hlc.#lastTimestamp) {
            ct = Hlc.#counter + 1;
        } else if (ts === remote.timestamp) {
            ct = remote.counter + 1;
        }

        Hlc.#lastTimestamp = ts;
        Hlc.#counter = ct;

        return Hlc.#buildFromComponents(ts, ct, Hlc.#currentClientId);
    }
    static #getNewHlc(now: number): Hlc {
        if (now > Hlc.#lastTimestamp) {
            Hlc.#lastTimestamp = now;
            Hlc.#counter = 0;
        } else {
            Hlc.#counter++;
        }
        return Hlc.#buildFromComponents(Hlc.#lastTimestamp, Hlc.#counter, Hlc.#currentClientId);
    }

    /**
     * Returns the lowest possible HLC for a given epoch timestamp (counter = 0, min clientId).
     * Useful for range queries and sync boundaries without mutating the local HLC clock.
     */
    static lowerBound(timestamp: number): Hlc {
        if (!Number.isFinite(timestamp)) {
            throw new Exception('Timestamp must be a finite number.', { code: 'HLC_INVALID_TIMESTAMP' });
        }
        const clampedTs = Math.max(0, Math.trunc(timestamp));
        return Hlc.#buildFromComponents(clampedTs, 0, Hlc.#reservedClientId);
    }

    static parseHlcString(hlcString: string): Hlc {
        return Hlc.#buildFromHlcString(hlcString);
    }

    static generate(hlc?: HLC): Hlc {
        if (!Hlc.#currentClientId) {
            throw new Exception('Hlc is not initialized. Call Hlc.init() first.', { code: 'HLC_NOT_INITIALIZED' });
        }
        const now = Hlc.now();
        return hlc ? Hlc.#getUpdatedHlc(hlc, now) : Hlc.#getNewHlc(now);
    }

    static init = /* @__PURE__ */ (() => {
        let initialized = false;

        const CLIENT_ID_REGEX = /^[0-9a-z]{15}$/;
        const MAX_TIMESTAMP = 36 ** 9 - 1; // Maximum value for a 9-character base-36 string ('zzzzzzzzz')
        const MAX_COUNTER = 36 ** 4 - 1; // Maximum value for a 4-character base-36 string ('zzzz' - 1,679,615)

        return (clientId: string, maxOffsetTolerance?: number, initialState?: { timestampOffset?: number, lastTimestamp?: number, lastCounter?: number }): void => {
            if (initialized) {
                throw new Exception('Hlc has already been initialized. Initialization can only be done once.', {
                    code: 'HLC_INITIALIZATION_ERROR'
                });
            }

            if (!Guards.isString(clientId) || !CLIENT_ID_REGEX.test(clientId)) {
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
            if (Math.abs(timestampOffset) > tolerance) {
                throw new Exception(`Timestamp offset exceeds maximum tolerance of ${tolerance} milliseconds.`, {
                    code: 'ERR_DEVICE_TIME_INACCURATE'
                });
            }
            if (!Number.isSafeInteger(lastTimestamp) || lastTimestamp < 0 || lastTimestamp > MAX_TIMESTAMP) {
                throw new Exception(`lastTimestamp out of valid range. Received: ${lastTimestamp}`, {
                    code: 'HLC_INITIALIZATION_ERROR'
                });
            }
            if (!Number.isInteger(lastCounter) || lastCounter < 0 || lastCounter > MAX_COUNTER) {
                throw new Exception(`lastCounter out of valid range. Received: ${lastCounter}`, {
                    code: 'HLC_INITIALIZATION_ERROR'
                });
            }

            Hlc.#currentClientId = clientId;
            Hlc.#maxOffsetTolerance = tolerance;
            Hlc.#timestampOffset = timestampOffset;
            Hlc.#lastTimestamp = lastTimestamp;
            Hlc.#counter = lastCounter;

            initialized = true;
        }
    })();

    /*************************** Static Methods: End *******************************/
}
