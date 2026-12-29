# 📐 `@dakiya/schemas`

Ahead-of-Time (AOT) compiled **TypeBox** schema definitions, runtime validators, JSON serializers, and TypeScript types shared across `dakiya-client` and `dakiya-server`.

---

## 🎯 Why AOT Compilation?

Compiling TypeBox schemas at runtime uses `eval` / `new Function`, which conflicts with strict Content Security Policies (CSP) and adds startup latency. `@dakiya/schemas` solves this with `scripts/compiler.ts`:

1. **Build-Time Audit:** Walks every schema in `SCHEMA_REGISTRY` and rejects unsupported JSON Schema keywords or unknown string formats before code is emitted.
2. **Static Code Generation:** Emits standalone, CSP-safe check functions, ASTs, and serializers into `src/__precompiled__/` (gitignored).
3. **Single Source of Truth:** Client validation, Fastify request/response validation, Swagger OpenAPI `$ref` specs, and TypeScript interfaces all derive from the exact same definitions.

---

## 📂 Directory Structure

```text
packages/schemas/
├── scripts/
│   └── compiler.ts         # AOT TypeBox compiler & schema auditor
├── src/
│   ├── core/
│   │   ├── schema.ts       # DType primitives (Uuid, Epoch, Hlc, JsonB, DbTable, etc.)
│   │   └── registry.ts     # Master SCHEMA_REGISTRY & SchemaId union type
│   ├── definitions/
│   │   ├── apis/           # ApiSchema helpers + auth, sync, system API contracts
│   │   ├── client/         # Client-specific local SQLite entities (Profile, ClientUser, etc.)
│   │   ├── server/         # Server PostgreSQL entities (User, Device, Conversation, etc.)
│   │   └── shared/         # Shared entities & enums (Message, reactions, options, metadata)
│   ├── types/              # Static TypeScript interfaces derived via DTypeOf<typeof Schema>
│   ├── __precompiled__/    # Auto-generated validators (created by `npm run generate`)
│   └── index.ts            # Public barrel export
├── test/                   # Unit & AOT validation tests mirroring src/
├── tsconfig.json
└── package.json
```

---

## 🧩 Core Primitives

### `DType` (`src/core/schema.ts`)
Domain-specific wrapper over TypeBox providing:
* **Standard types:** `String`, `Number`, `Boolean`, `Literal`, `Object`, `Array`, `Optional`, `Union`, `Intersection`.
* **Dakiya domain types:**
  * `DType.Uuid()` — UUID string.
  * `DType.Epoch()` — Millisecond epoch number.
  * `DType.Hlc()` — Hybrid Logical Clock string.
  * `DType.JsonB(schema)` — Accepts either a serialized JSON string or the typed object/array.
  * `DType.DbTable(schema, { $id })` — Automatically intersects standard audit/sync columns (`id`, `createdAt`, `updatedAt`, `hlc`).

### `ApiSchema` (`src/definitions/apis/api.ts`)
Helpers for consistent API contracts: `ApiSchema.query()`, `ApiSchema.body()`, `ApiSchema.success()` (with optional `pagination` and `metaSchema`), and `ApiSchema.error()`.

---

## ➕ Adding a New Schema

1. Define the schema in the appropriate `src/definitions/` folder with a unique `$id`.
2. Export its static TypeScript type in `src/types/` using `DTypeOf<typeof MySchema>`.
3. Register the schema in `SCHEMA_REGISTRY` inside `src/core/registry.ts`.
4. Re-export the generated validator if needed and rebuild the package:
   ```bash
   npm run schemas:build
   ```

---

## 📜 Scripts

Run inside `packages/schemas/` (or from root with the `schemas:` prefix, e.g., `npm run schemas:build`):

| Script | Command | Description |
| :--- | :--- | :--- |
| `npm run generate` | `tsx scripts/compiler.ts` | Audits all registered schemas and generates `src/__precompiled__/`. |
| `npm run clean` | `rm -rf dist src/__precompiled__` | Removes compiled declarations and precompiled validators. |
| `npm run build` | `npm run clean && npm run generate && tsc` | Full clean, AOT codegen, and `.d.ts` declaration emit into `dist/`. |
| `npm test` | `node --import tsx --test "test/**/*.test.ts"` | Runs schema and AOT validator tests via `node:test`. |
| `npm run coverage` | `node --import tsx --test --experimental-test-coverage ...` | Runs tests with V8 coverage (excluding `src/__precompiled__/`) and writes `coverage/lcov.info`. |
