# Server Plugin Pipeline (`server/src/app/plugins/`)

`AppPlugins` (`plugins/index.ts`) registers global plugins in strict order:
1. `GlobalSecurity` (`security.ts`) — Helmet + CORS.
2. `GlobalSchemas` (`schema.ts`) — Registers `@dakiya/schemas` AOT validators/serializers with Fastify.
3. `DakiyaSwagger` (`swagger.ts`) — OpenAPI docs powered by schema `$id` refs.
4. `ApiResponder` (`responder.ts`) — Unwraps `ApiResponse` and normalizes errors.
5. `GlobalThrottler` (`throttler.ts`) — Per-route rate limiting via `config.throttle`.
6. `DakiyaAuth` (`auth.ts`) — Bearer session validation.
7. `Startup` (`startup.ts`) — Initializes PostgreSQL, NATS, and Cache.

## Authentication (`plugins/auth.ts`)
- Triggered automatically on `onRequest` whenever `request.routeOptions.schema?.security` contains `"bearerAuth"` (set via `auth: true` in `Schemas.route()`).
- Calls `extractBearerToken(request.headers.authorization)` and `validateSession(token)`.
- Populates `request.session` (`uid`, `cid`). Throws `401 AUTH_UNAUTHORIZED` on missing/invalid tokens.

## Response & Error Normalization (`plugins/responder.ts`)
- `ApiResponse` returned from a handler is unwrapped in `preSerialization` into `{ data, pagination?, meta? }` with `response.code(payload.status)`.
- Unmatched routes return `404` `{ requestId, code: 'ROUTE_NOT_FOUND', message }`.
- Incoming `SchemaValidationError` returns `400` `{ requestId, code: 'DAKIYA_VALIDATION_ERROR', message, issues }`.
- Outgoing serialization `SchemaValidationError` logs the schema mismatch and returns `500 INTERNAL_SERVER_ERROR`.
- `ApiException` returns `error.httpCode` with `{ requestId, code, message }`.
