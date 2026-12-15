export type ThrottleKeyBy = 'ip' | 'identifier' | 'user';

export interface ThrottleRule {
    /** Unique bucket namespace prefix (e.g., "auth:login:ip"). */
    readonly scope: string;
    /** Dimension used to derive the caller key. */
    readonly keyBy: ThrottleKeyBy;
    /** Sustained request allowance per `windowMS` (sets refill rate: max / windowMS). */
    readonly max: number;
    /** Refill window duration in milliseconds. */
    readonly windowMS: number;
    /** Maximum instantaneous burst capacity in tokens (defaults to `max`). */
    readonly burst?: number;
    /** When true, reject requests with 503 if NATS is unavailable instead of failing open. */
    readonly failClosed: boolean;
}

export interface ThrottleResult {
    readonly allowed: boolean;
    readonly limit: number;
    readonly remaining: number;
    /** Milliseconds until 1 token is available (0 when allowed). */
    readonly retryAfterMS: number;
}

/**
 * Route-level throttle assignment:
 * - `false` exempts the route from global and module-level throttling (e.g., `/health`).
 * - A single `ThrottleRule` or array of rules enforces route-specific limits in `preHandler`.
 */
export type RouteThrottleConfig = false | ThrottleRule | readonly ThrottleRule[];
