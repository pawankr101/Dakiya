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

## Throttling (`plugins/throttler.ts` & `config/throttle.ts`)
- **Global baseline:** `THROTTLE.rules.global` runs on `onRequest` for every route except Swagger (`/docs`) and routes with `config: { throttle: false }` (e.g., `/health`).
- **Route rules:** Pass a rule or array of rules via `config: { throttle }` (runs in `preHandler`, after auth and body validation).
- **Module rules:** Use `applyThrottle(fastify, rules)` inside a module plugin to apply rules across all routes in that module.
- **Boot-time validation (`onRoute`):**
  - `keyBy: 'user'` requires `auth: true` in `Schemas.route()`, otherwise startup throws `DAKIYA_THROTTLER_CONFIG_ERROR`.
  - `keyBy: 'identifier'` requires `request.body` in `Schemas.route()`, otherwise startup throws `DAKIYA_THROTTLER_CONFIG_ERROR`.
- **Fail-closed behavior:** Rules with `failClosed: true` return `503 THROTTLE_UNAVAILABLE` if NATS is unreachable; exceeded limits return `429 TOO_MANY_REQUESTS` with `X-RateLimit-*` and `Retry-After` headers.
