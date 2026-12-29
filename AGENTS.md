# Dakiya — Agent Guide

Dakiya is a local-first, end-to-end communication and collaboration platform (TypeScript monorepo on Node.js 26).

## Monorepo Map
- `packages/utils/` (`@dakiya/utils`) — Shared primitives (`Hlc`, `Guards`, `Exception`, `Chrono`, `List`, `Dictionary`, `loop`, ID generators).
- `packages/schemas/` (`@dakiya/schemas`) — TypeBox schemas (`DType`, `ApiSchema`) AOT-compiled into CSP-safe validators and static types.
- `server/` (`dakiya-server`) — Fastify API, WebSocket/sync engine, PostgreSQL 18 + NATS KV storage.
- `client/` (`dakiya-client`) — React 19 + React Router 7 SPA, SCSS Modules, Web Workers, SQLite local storage, custom `esbuild` bundler (`client.js`).
- `docs/` — Architecture and database design (`docs/database-design.txt`, `docs/design-docs.txt`).

## Commands
- **Schemas (required after schema edits):** `npm run schemas:build` (or `npm run build` in `packages/schemas/`)
- **Utils build:** `npm run utils:build`
- **Tests:** Run `npm test` inside the target workspace (`packages/utils`, `packages/schemas`, `server`, `client`) or via root scripts (`client:test`, `server:test`, etc.) using Node's native `node:test`.
- **Lint & Format:** Biome (`biome.json` at root; e.g., `npm run client:lint`).

## Global Engineering Rules
- **Minimal dependencies:** Prefer native Node.js/Web APIs and `@dakiya/utils`.
- **Do NOT add:** `zod`, `yup`, `dotenv`, `tailwindcss`, `axios`, `lodash`, `vite`, `webpack`, `jest`, `vitest`, or ORMs.
- **No generated edits:** Never edit `packages/schemas/src/__precompiled__/` or `dist/` directories manually.
- **Testing:** Always use `node:test` + `node:assert/strict` (plus `@testing-library/react` + Happy DOM in `client/`). Mirror `src/` in `test/unit/` and group module tests in `test/integration/<module>/`.
- **Sync & Data Invariants:** All synced entities carry immutable `id` (UUID v7), `createdAt`, `updatedAt`, and `hlc` (Hybrid Logical Clock). Never expose password hashes in sync payloads.

## Workspace Skills (Load Before Editing)
- Editing `packages/schemas/` → load `dakiya-schemas`
- Editing `server/` → load `dakiya-server`
- Editing `client/` → load `dakiya-client`
- Using/extending `packages/utils/` → load `dakiya-utils`
