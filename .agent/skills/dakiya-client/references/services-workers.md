# Client Services, Workers & Schemas (`client/src/{services,workers,utils,schemas}/`)

## Client Schemas (`src/schemas/schemas.ts`)
- Register only the validators needed by the client inside `VALIDATORS` (keeps browser bundles tree-shaken).
- Initialize once at startup via `Schemas.init()`, then fetch with `Schemas.getSchema('UserSchema')`.
- Each returned `Schema` exposes `isValid`, `validate`, `deserialize`, and `serialize`.

## HTTP API Client (`src/services/api.ts`)
- Uses native `fetch` (no Axios).
- Target interface: `Api` (`get`, `post`, `put`, `patch`, `delete`) accepting `ApiOptions` (`method`, `body`, `headers`, `queryParams`, `timeout`).
- Deserialize/validate responses against `@dakiya/schemas` validators and surface errors using `Exception` from `@dakiya/utils`.

## Web Worker RPC (`src/workers/index.ts` & `src/utils/worker.ts`)
- `client.js` compiles `src/workers/index.ts` to `worker.js`.
- Main thread invokes worker methods via `callWorkerMethod<T>(method, arg)` in `src/utils/worker.ts`.
- Offload heavy sync diffing, SQLite batching, or crypto/serialization work to the worker to keep UI frames responsive.
- Note: When expanding `callWorkerMethod` for concurrent requests, correlate messages by request ID rather than overwriting a single `worker.onmessage` handler.
