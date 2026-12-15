import { Chrono } from "@dakiya/utils";
import type { FastifySchema } from "fastify";
import { THROTTLE } from "../config";
import { Schemas } from "../schemas";
import { Nats } from "../services";
import { PG } from "../storage";
import { ApiResponse } from "./response";
import type { AppFastify, AppPlugin } from "./types";

const HealthSchema: FastifySchema = Schemas.route({
    tags: ['System'],
    summary: 'Liveliness and Readiness Probe',
    description: 'Verifies HTTP server Liveliness and active connections to Database and Cache.',
    response: {
        200: 'SystemHealthSuccessSchema',
        503: 'SystemHealthFailureSchema'
    }
});

const healthHandler = async () => {
    const [pgOk, natsOk] = await Promise.all([
        PG.ping(),
        Nats.ping()
    ]);

    const healthy = pgOk && natsOk;

    return new ApiResponse(healthy ? 200 : 503, {
        healthy,
        timestamp: Chrono.now(),
        services: {
            postgres: { status: pgOk ? 'connected' : 'disconnected' },
            nats: { status: natsOk ? 'connected' : 'disconnected' }
        }
    });
};

const TimeSchema: FastifySchema = Schemas.route({
    tags: ['System'],
    summary: 'Get Server Time',
    description: 'Returns the current server time in Unix milliseconds time format.',
    response: {
        200: 'SystemTimeResponseSchema'
    }
});

const timeHandler = async () => {
    return new ApiResponse(200, {
        timestamp: Chrono.now()
    });
};

export const SystemRoutes: AppPlugin = async (fastify: AppFastify) => {
    fastify.get('/health', {
        schema: HealthSchema,
        config: { throttle: false }
    }, healthHandler);
    fastify.get('/time', {
        schema: TimeSchema,
        config: { throttle: THROTTLE.rules.systemTime }
    }, timeHandler);
};
