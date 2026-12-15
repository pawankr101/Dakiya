import { Exception, Guards } from "@dakiya/utils";
import { fastifyPlugin } from "fastify-plugin";
import { API_DOCS, THROTTLE } from "../../config";
import { Throttler } from "../../services";
import { ApiException } from "../exception";
import type { AppFastify, AppPlugin, RouteThrottleConfig, ThrottleResult, ThrottleRule } from "../types";

declare module "fastify" {
    interface FastifyContextConfig {
        throttle?: RouteThrottleConfig;
    }
}

interface ThrottleRequest {
    readonly ip: string;
    readonly url: string;
    readonly body: unknown;
    readonly session?: { readonly uid?: string };
    readonly routeOptions: {
        readonly config?: { readonly throttle?: RouteThrottleConfig };
    };
}

interface ThrottleReply {
    getHeader(name: string): number | string | string[] | undefined;
    header(name: string, value: string | number): unknown;
}

interface ThrottleRouteMeta {
    readonly method: string | string[];
    readonly url: string;
    readonly schema?: {
        readonly body?: unknown;
        readonly security?: ReadonlyArray<Record<string, unknown>>;
    };
}

const toRuleList = (rules: ThrottleRule | readonly ThrottleRule[]): readonly ThrottleRule[] => {
    return Array.isArray(rules) ? rules : [rules] as readonly ThrottleRule[];
};

const isSwaggerPath = (url: string): boolean => {
    const path = url.split("?")[0];
    return path === API_DOCS.routePrefix || path.startsWith(`${API_DOCS.routePrefix}/`);
};

const assertRouteRuleCompatibility = (route: ThrottleRouteMeta, rule: ThrottleRule): void => {
    const label = `${Array.isArray(route.method) ? route.method.join(",") : route.method} ${route.url}`;

    if (rule.keyBy === "user") {
        const requiresAuth = route.schema?.security?.some((item) => "bearerAuth" in item) ?? false;
        if (!requiresAuth) {
            throw new Exception(
                `Throttle rule "${rule.scope}" (keyBy: "user") attached to unauthenticated route "${label}".`,
                { code: "DAKIYA_THROTTLER_CONFIG_ERROR" }
            );
        }
    }

    if (rule.keyBy === "identifier" && !route.schema?.body) {
        throw new Exception(
            `Throttle rule "${rule.scope}" (keyBy: "identifier") attached to route "${label}" without a body schema.`,
            { code: "DAKIYA_THROTTLER_CONFIG_ERROR" }
        );
    }
};

const resolveKey = (request: ThrottleRequest, rule: ThrottleRule): string | undefined => {
    switch (rule.keyBy) {
        case "ip":
            return request.ip;
        case "user":
            return request.session?.uid;
        case "identifier": {
            const raw = (request.body as { identifier?: unknown } | undefined)?.identifier;
            return Guards.isString(raw) ? raw : undefined;
        }
    }
};

const applyRateLimitHeaders = (reply: ThrottleReply, result: ThrottleResult): void => {
    const existing = reply.getHeader("X-RateLimit-Remaining");
    const existingRemaining = Number(existing);
    const shouldOverwrite =
        !result.allowed ||
        existing === undefined ||
        Number.isNaN(existingRemaining) ||
        result.remaining < existingRemaining;

    if (shouldOverwrite) {
        reply.header("X-RateLimit-Limit", result.limit);
        reply.header("X-RateLimit-Remaining", result.remaining);
    }

    if (!result.allowed) {
        reply.header("Retry-After", Math.max(1, Math.ceil(result.retryAfterMS / 1000)));
    }
};

const enforceRule = async (request: ThrottleRequest, reply: ThrottleReply, rule: ThrottleRule): Promise<void> => {
    const key = resolveKey(request, rule);
    if (!key) return;

    let result: ThrottleResult;
    try {
        result = await Throttler.consume(key, rule);
    } catch (error) {
        if (error instanceof Exception && error.code === "DAKIYA_THROTTLER_UNAVAILABLE") {
            throw new ApiException("Service temporarily unavailable. Please try again shortly.", {
                code: "THROTTLE_UNAVAILABLE",
                httpCode: 503
            });
        }
        throw error;
    }

    applyRateLimitHeaders(reply, result);

    if (!result.allowed) {
        throw new ApiException("Too many requests. Please try again later.", {
            code: "TOO_MANY_REQUESTS",
            httpCode: 429
        });
    }
};

/**
 * Attaches encapsulated module-level throttling to a `ModuleRoute` plugin.
 * Stacks cleanly with both the global IP limit and any route-specific `config.throttle` rules.
 * Individual routes inside the module can opt out with `config: { throttle: false }`.
 */
export const applyThrottle = (fastify: AppFastify, rules: ThrottleRule | readonly ThrottleRule[]): void => {
    if (!THROTTLE.enabled) return;

    const ruleList = toRuleList(rules);

    fastify.addHook("onRoute", (routeOptions) => {
        if (routeOptions.config?.throttle === false) return;
        for (const rule of ruleList) {
            assertRouteRuleCompatibility(routeOptions, rule);
        }
    });

    fastify.addHook("preHandler", async (request, reply) => {
        if (request.routeOptions.config?.throttle === false) return;
        for (const rule of ruleList) {
            await enforceRule(request, reply, rule);
        }
    });
};

export const GlobalThrottler: AppPlugin = fastifyPlugin(async (fastify: AppFastify) => {
    if (!THROTTLE.enabled) return;

    // Validate route-level throttle assignments at boot time
    fastify.addHook("onRoute", (routeOptions) => {
        const config = routeOptions.config?.throttle;
        if (!config) return;
        for (const rule of toRuleList(config)) {
            assertRouteRuleCompatibility(routeOptions, rule);
        }
    });

    // 1. Global IP baseline runs before DakiyaAuth and JSON body parsing
    fastify.addHook("onRequest", async (request, reply) => {
        if (request.routeOptions.config?.throttle === false || isSwaggerPath(request.url)) {
            return;
        }
        await enforceRule(request, reply, THROTTLE.rules.global);
    });

    // 2. Route-specific rules run after DakiyaAuth and GlobalSchemas validation
    fastify.addHook("preHandler", async (request, reply) => {
        const config = request.routeOptions.config?.throttle;
        if (!config) return;
        for (const rule of toRuleList(config)) {
            await enforceRule(request, reply, rule);
        }
    });
});
