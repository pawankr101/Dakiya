import { fastifyPlugin } from "fastify-plugin";
import { type Session, validateSession } from "../../services";
import { ApiException } from "../exception";
import type { AppFastify, AppPlugin } from "../types";

declare module "fastify" {
    interface FastifyRequest {
        session: Session;
    }
}

export const extractBearerToken = (authHeader?: string): string | undefined => {
    if (!authHeader?.startsWith("Bearer ")) return undefined;
    return authHeader.slice(7).trim() || undefined;
};

export const Authentication: AppPlugin = fastifyPlugin(async (fastify: AppFastify) => {
    fastify.decorateRequest("session", null as unknown as Session);

    fastify.addHook("onRequest", async (request) => {
        const security = request.routeOptions.schema?.security;
        if(!security) return;
        const requiresAuth = security.some((item) => "bearerAuth" in item);
        if (!requiresAuth) return;

        const token = extractBearerToken(request.headers.authorization);
        if (!token) {
            throw new ApiException("Authorization token is required.", {
                code: "AUTH_UNAUTHORIZED",
                httpCode: 401
            });
        }

        const session = await validateSession(token);
        if (!session) {
            throw new ApiException("Invalid or expired session.", {
                code: "AUTH_UNAUTHORIZED",
                httpCode: 401
            });
        }

        request.session = session;
    });
});
