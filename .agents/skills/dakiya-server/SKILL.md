---
name: dakiya-server
description: Build Fastify API modules, routes, controllers, services, repositories, plugins, and node:test suites in server/. Use when creating or editing backend endpoints, auth, sync, throttling, PostgreSQL queries, or NATS services.
---

# Dakiya Server (`dakiya-server`)

Implement Fastify modules, handlers, and tests following Dakiya's layered backend architecture in `server/src/`.

## Module Structure (`server/src/app/modules/<feature>/`)
Every feature module has 5 files:
1. `<feature>.type.ts` — Route types derived via `Schemas.TypeOf<'SchemaId'>` and module-local interfaces.
2. `<feature>.schema.ts` — Fastify schemas built via `Schemas.route({ tags, summary, description, auth?, request?, response })`.
3. `<feature>.service.ts` — Business logic calling `storage/db/repositories/` and `services/`.
4. `<feature>.controller.ts` — Thin `EndPointHandler` functions returning `new ApiResponse(status, data, options?)`.
5. `index.ts` — `AppPlugin` registering routes with `schema` and `config: { throttle }`, then mounted in `server/src/app/modules/index.ts`.

## Conventions & Guardrails
- **Responses:** Always return `new ApiResponse(status, data, { pagination?, meta? })`. Never manually wrap `{ data }`—`ApiResponder` handles serialization.
- **Errors:** Throw `new ApiException(message, { code, httpCode })` or `ApiException.from(error, { code, httpCode })`.
- **Auth:** Set `auth: true` in `Schemas.route()` to enforce Bearer token authentication and populate `request.session` (`uid`, `cid`).
- **Throttling:** Attach a rule (or array of rules) from `THROTTLE.rules` via `config: { throttle }`.
- **Reuse Workspace Packages:** Use `@dakiya/schemas` (via `server/src/schemas`) and `@dakiya/utils` (`Guards`, `loop`, `Hlc`, `Chrono`, `Exception`).
- **No Heavy Deps:** Do NOT add `dotenv`, `zod`, `jest`, `vitest`, or ORMs.
- **Tests:** Mirror `server/src/` in `server/test/unit/` and group module tests under `server/test/integration/<module>/`. Use `node:test` and `node:assert/strict`. Run `npm test` in `server/` (or `npm run server:test` from root).
- **Server Schema Registration:** After adding a schema in `@dakiya/schemas`, you MUST also register its `<SchemaId>Validator` in `VALIDATORS` inside `server/src/schemas/schemas.ts` (and re-export its type there if needed), or `GlobalSchemas` will throw `DAKIYA_SCHEMA_ERROR` at startup.
- **Route Schemas:** `Schemas.route()` auto-injects `400` (`ApiErrorWithIssuesSchema`), `404`, `429`, `500`, and `503` (`ApiErrorSchema`)—only declare `200` and domain-specific error codes (`401`, `403`, `409`).

## References
- Full module scaffolding template: [references/modules.md](references/modules.md)
- Plugin pipeline, auth & error handling: [references/plugins.md](references/plugins.md)
- Database, repositories & sync rules: [references/storage.md](references/storage.md)
