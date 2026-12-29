# ⚙️ Dakiya Server (`dakiya-server`)

Backend API and WebSocket server for **Dakiya**, built on **Node.js `>=26`**, **Fastify 5**, **PostgreSQL**, and **NATS JetStream / KV**. Designed for low-latency local-first sync, strict schema enforcement, and minimal runtime overhead.

---

## 🏗️ Architecture Overview

### Core Layers
* **Transport (`src/servers/`):** Singleton `HttpServer` supporting HTTP/1.1 or HTTP/2 over HTTP or HTTPS, paired with a `WsServer` (`ws`) upgrade handler.
* **Application & Plugins (`src/app/plugins/`):** Registered in strict boot order:
  1. `GlobalSecurity` — `@fastify/helmet` headers and `@fastify/cors`.
  2. `GlobalSchemas` — Initializes `@dakiya/schemas` AOT validators and registers JSON Schema ASTs with Fastify for `$ref` resolution.
  3. `DakiyaSwagger` — OpenAPI spec (`@fastify/swagger`) and interactive Swagger UI (`@fastify/swagger-ui`).
  4. `ApiResponder` — Standardizes responses (`ApiResponse`) and maps validation, serialization, `ApiException`, and unhandled errors.
  5. `GlobalThrottler` — Distributed token-bucket rate limiting backed by NATS Memory KV, supporting global IP baselines, module-level rules (`applyThrottle`), and per-route `config.throttle` overrides.
  6. `DakiyaAuth` — Bearer JWT extraction and NATS KV session validation (`request.session`).
  7. `Startup` — Initializes NATS, Cache, Throttler, PostgreSQL (DB/tables/triggers), and HLC clock sync; handles graceful shutdown on `onClose`.
* **Modules (`src/app/modules/` & `src/app/system.routes.ts`):**
  * `auth` — User registration, login (username/email/mobile + scrypt verification), device lifecycle, and logout.
  * `sync` — HLC-based incremental & initial `pull` (with MVCC lookback window) and `push` endpoints.
  * `system` — Health checks (PostgreSQL + NATS ping) and server time endpoints.
* **Storage (`src/storage/`):**
  * **PostgreSQL (`storage/db/pg/`):** Auto-bootstraps enums, tables, sync/FK indexes, and PL/pgSQL triggers (immutable tombstones, immutable device revocation, automatic group ownership transfer, message chain tombstones, and exclusion hierarchy enforcement).
  * **Cache (`storage/cache/`):** `NatsStore`-backed KV cache with per-key `maxAgeMS` TTL and sliding `autoRefresh`.
* **Worker Thread Pool (`src/utils/threads.ts`, `src/workers/`):** Dynamic pool (`Thread`, `ThreadStack`, `Queue`) with idle-thread unref and automatic retry for CPU-bound tasks.

---

## 📂 Directory Structure

```text
server/
├── src/
│   ├── app/
│   │   ├── modules/        # Feature modules (auth, sync)
│   │   ├── plugins/        # Fastify plugins (security, schema, swagger, responder, throttler, auth, startup)
│   │   ├── app.ts          # Application bootstrap & graceful shutdown
│   │   ├── app.route.ts    # Root route registration
│   │   ├── exception.ts    # ApiException (extends @dakiya/utils Exception)
│   │   ├── response.ts     # ApiResponse envelope
│   │   └── system.routes.ts# /health and /time endpoints
│   ├── config/             # Environment-backed config (app, storage, throttle)
│   ├── schemas/            # Server @dakiya/schemas registry & Fastify route builder
│   ├── servers/            # HTTP/1.1, HTTP/2, and WebSocket server wrappers
│   ├── services/           # auth, jwt, hlc, nats (Nats + NatsStore), throttler
│   ├── storage/            # PostgreSQL connection/queries/repositories & NATS Cache
│   ├── types/              # Server-only TypeScript definitions
│   ├── utils/              # CLI confirmation prompt & Worker Thread pool
│   ├── workers/            # Worker thread entry point and task methods
│   ├── env.d.ts            # ProcessEnv type declarations
│   └── index.ts            # Application entry point
├── test/
│   ├── unit/               # Unit tests mirroring server/src/ (no DB/NATS required)
│   └── integration/        # Module-level integration tests (auth, sync, system) via fastify.inject()
├── server.js               # Custom esbuild builder & AppRunner (worker/process modes)
├── tsconfig.json           # Development TypeScript configuration
├── tsconfig.prod.json      # Production TypeScript configuration
└── package.json
```

---

## ⚙️ Environment Variables

Create an environment file in `server/` (e.g., `.env.dev`, or `.env.test` for integration tests) matching `src/env.d.ts`:

| Variable | Description |
| :--- | :--- |
| `DAKIYA_ENV` | Runtime environment: `dev`, `uat`, `test`, or `prod`. |
| `DAKIYA_SERVER_HOST` | Server bind host (e.g., `127.0.0.1`). |
| `DAKIYA_SERVER_PORT` | Server bind port. |
| `DAKIYA_SERVER_TRUST_PROXY` | Fastify `trustProxy` setting (`true`, hop count, CIDR, etc.). |
| `DAKIYA_JWT_SECRET` | Secret key used by `jws` to sign and verify session tokens. |
| `DAKIYA_DB_HOST` | PostgreSQL host. |
| `DAKIYA_DB_PORT` | PostgreSQL port. |
| `DAKIYA_DB_DATABASE` | PostgreSQL database name. |
| `DAKIYA_DB_USER` | PostgreSQL username. |
| `DAKIYA_DB_PASSWORD` | PostgreSQL password. |
| `DAKIYA_DB_DELETE_OLD_DATABASE` | Controls destructive DB reset prompt in non-prod environments (set to `false` in `.env.test`). |
| `DAKIYA_NATS_HOST` | NATS server host. |
| `DAKIYA_NATS_PORT` | NATS server port. |
| `DAKIYA_NATS_USER` | NATS authentication username. |
| `DAKIYA_NATS_PASSWORD` | NATS authentication password. |
| `DAKIYA_CACHE_DATABASE` | NATS KV bucket name for the cache store. |
| `DAKIYA_THROTTLE_MAX_BYTES` | Optional max memory bytes for the NATS KV throttler bucket (default: `32 MB`). |
| `WS_NO_BUFFER_UTIL` | Optional `ws` native addon toggle. |
| `WS_NO_UTF_8_VALIDATE` | Optional `ws` UTF-8 validation toggle. |

*(For local HTTPS/HTTP2 development, see [docs/self-signed-ssl-cert-generation.md](../docs/self-signed-ssl-cert-generation.md).)*

---

## 📜 Scripts

Run inside `server/` (or from root with the `server:` prefix, e.g., `npm run server:start`):

| Script | Command | Description |
| :--- | :--- | :--- |
| `npm start` | `node ./server.js` | Builds, watches `src/`, and runs the server inside a hot-restarting **Worker Thread** (fast restarts). |
| `npm run start:process` | `node ./server.js --process` | Same as `start`, but runs the server in a spawned **Child Process**. |
| `npm run build` | `node ./server.js --build` | Runs a development `esbuild` bundle into `server/dist/`. |
| `npm run build:prod` | `node ./server.js --build --prod` | Runs a minified production build using `tsconfig.prod.json`. |
| `npm run lint` | `biome check --config-path=../biome.json ./src` | Runs Biome lint and format checks on `src/`. |
| `npm test` | `node --env-file-if-exists=.env.test --import tsx --test --test-concurrency=1 "test/**/*.test.ts"` | Runs unit and integration tests via `node:test` (automatically loads `.env.test` if present). |
| `npm run coverage` | `node --env-file-if-exists=.env.test --import tsx --test --test-concurrency=1 --experimental-test-coverage ...` | Runs tests with V8 coverage and writes `coverage/lcov.info`. |

*Tip: Run watch mode with `npm test -- --watch` or filter tests by name with `npm test -- --test-name-pattern="Auth"`.*
