---
name: dakiya-client
description: Build React 19 UI modules, components, SCSS Modules, custom esbuild config, Web Workers, SQLite storage, and tests in client/. Use when working on frontend pages, styling, routing, client.js, API calls, or client tests.
---

# Dakiya Client (`dakiya-client`)

Build the React 19 SPA in `client/src/` using React Router 7, SCSS Modules, native `fetch`, Web Workers, and the custom `esbuild` orchestrator (`client/client.js`).

## Directory Conventions
- `src/app/modules/<feature>/` — Route-level feature views (`<feature>.tsx`, `<feature>.module.scss`).
- `src/app/components/<name>/` — Reusable UI components.
- `src/app/app.route.tsx` — Central `ROUTES: RouteObject[]` table.
- `src/schemas/schemas.ts` — Client wrapper over `@dakiya/schemas` (`VALIDATORS` registry + `Schemas.getSchema()`).
- `src/services/api.ts` — Native `fetch`-based HTTP client.
- `src/workers/index.ts` & `src/utils/worker.ts` — Dedicated Web Worker (`worker.js`) and RPC caller.
- `src/storage/sqlite/` — Local-first SQLite connection and persistence layer.

## Guardrails
- **Styling:** Use scoped SCSS Modules (`*.module.scss`) for components and `src/index.scss` for globals. Do NOT add Tailwind CSS or CSS-in-JS libraries (migrate legacy MUI components toward SCSS Modules when refactoring).
- **Bundler:** `client/client.js` drives `esbuild` directly with the `dakiya-scss` plugin (`sass` `compileAsync`). Do NOT introduce Vite, Webpack, or Parcel.
- **Validation & Utils:** Use `Schemas.getSchema(id)` and `@dakiya/utils` (`Guards`, `Exception`, `loop`, `Hlc`).
- **Tests:** Place unit tests in `client/test/unit/` (mirroring `src/`) and integration tests in `client/test/integration/`. Use `node:test`, `node:assert/strict`, and `@testing-library/react` (`test/setup.ts` registers Happy DOM and stubs `.scss`/`.module.scss`).
- **Verification:** Run `npm test` and `npm run lint` (Biome) in `client/` after changes.

## References
- App routing, modules, SCSS & tests: [references/app.md](references/app.md)
- API client, Web Workers & client schemas: [references/services-workers.md](references/services-workers.md)
- Local-first SQLite storage: [references/storage.md](references/storage.md)
