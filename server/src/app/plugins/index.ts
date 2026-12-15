import { fastifyPlugin } from "fastify-plugin";
import type { AppFastify, AppPlugin } from "../types";
import { DakiyaAuth } from "./auth";
import { ApiResponder } from "./responder";
import { GlobalSchemas } from "./schema";
import { GlobalSecurity } from "./security";
import { Startup } from "./startup";
import { DakiyaSwagger } from "./swagger";
import { GlobalThrottler } from "./throttler";

export const AppPlugins: AppPlugin = fastifyPlugin(async (fastify: AppFastify) => {

	// Global Security Plugin (Helmet + CORS)
    await fastify.register(GlobalSecurity);

    // Global Schemas
    await fastify.register(GlobalSchemas);

    // Dakiya Swagger Plugin
    await fastify.register(DakiyaSwagger);

    // API Responder Plugin (Response Formatter)
    await fastify.register(ApiResponder);

    // Global Throttler Plugin (Rate Limiting)
    await fastify.register(GlobalThrottler);

    // Authentication Plugin (JWT Auth, Session Management)
    await fastify.register(DakiyaAuth);

    // Startup Plugin (Initialize NATS, Cache, DB, etc.)
    await fastify.register(Startup);
});
