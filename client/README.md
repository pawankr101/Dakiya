# 🖥️ Dakiya Client (`dakiya-client`)

Single Page Web Application (SPA) for **Dakiya**, built with **React 19**, **React Router 7**, **TypeScript 7**, and **SCSS / SCSS Modules**, powered by a custom `esbuild` bundler and in-memory static development server (`client.js`).

---

## 🛠️ Stack & Key Capabilities

* **UI & Routing:** React 19 (`react-jsx`) with `react-router-dom` v7 (`createBrowserRouter`).
* **Styling:** Dart Sass (`sass`) integrated via the custom `dakiya-scss` `esbuild` plugin supporting both global `.scss` stylesheets and scoped `.module.scss` CSS Modules (`local-css`).
* **Local-First Storage:** SQLite integration (`@op-engineering/op-sqlite` / `@sqlite.org/sqlite-wasm`) under `src/storage/`.
* **Off-Main-Thread Work:** Dedicated Web Worker bundle (`worker.js`) built from `src/workers/index.ts` and invoked via `src/utils/worker.ts`.
* **Shared Contracts:** Consumes `@dakiya/schemas` (wrapped in `src/schemas/`) and `@dakiya/utils` directly from workspace source.
* **Testing:** Node.js 26 `node:test` + `node:assert/strict` with Happy DOM (`@happy-dom/global-registrator`), React Testing Library, and a custom ESM loader hook (`test/setup.ts`) for `.scss` / `.module.scss` imports.

---

## 📂 Directory Structure

```text
client/
├── src/
│   ├── app/
│   │   ├── components/     # Reusable UI components (chat, dashboard, login)
│   │   ├── modules/        # Route-level feature views (dashboard, login)
│   │   ├── app.route.tsx   # Route definitions
│   │   ├── app.router.tsx  # BrowserRouter wrapper
│   │   ├── app.tsx         # Root <App/> component
│   │   └── icons.tsx       # Custom SVG icon components
│   ├── assets/             # Fonts (OpenSans) and favicon (dakiya.ico)
│   ├── schemas/            # Client-side @dakiya/schemas validator wrappers
│   ├── services/           # Native fetch-based HTTP client (api.ts)
│   ├── storage/            # Local-first SQLite connection & data layer
│   ├── types/              # Client-specific TypeScript types
│   ├── utils/              # Client helpers (Web Worker RPC wrapper)
│   ├── workers/            # Web Worker entry point
│   ├── config.ts           # Client runtime configuration
│   ├── declarations.d.ts   # Asset & SCSS/CSS Module type declarations
│   ├── index.html          # SPA HTML shell
│   ├── index.scss          # Global entry stylesheet
│   └── index.tsx           # React DOM mount entry
├── test/
│   ├── setup.ts            # Happy DOM globals & .scss/.module.scss ESM loader hook
│   ├── unit/               # Unit tests mirroring client/src/
│   └── integration/        # Module-level integration tests (e.g., login, dashboard)
├── client.js               # Custom esbuild builder & dev static server
├── tsconfig.json           # Development TypeScript configuration
├── tsconfig.prod.json      # Strict production TypeScript configuration
└── package.json
```

---

## 🔧 Build & Dev Orchestrator (`client.js`)

Instead of Vite or Webpack, `client.js` drives `esbuild` directly:

* **Entry Points:** Compiles `src/index.tsx` → `main.js`/`main.css`, `src/workers/index.ts` → `worker.js`, `src/index.html` → `index.html`, and `src/assets/dakiya.ico` → `favicon.ico`.
* **SCSS & SCSS Modules (`dakiya-scss`):**
  * `*.scss` files compile to global CSS bundled into `main.css`.
  * `*.module.scss` files compile with `esbuild`'s `local-css` loader, exporting scoped class maps to TSX components.
  * Development mode emits inline source maps; production mode outputs compressed CSS.
* **Dev Mode (`npm start`):** Builds into an in-memory `StaticFiles` cache, serves files over HTTP with SPA fallback to `index.html`, and watches `src/` recursively for automatic rebuilds.
* **Prod Mode (`npm run build`):** Cleans `dist/`, compiles with `tsconfig.prod.json`, minifies, tree-shakes, and writes static assets to `client/dist/`.

---

## ⚙️ Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `HOST` | `127.0.0.1` | Host interface for the local dev static server. |
| `PORT` | `4000` | Port for the local dev static server. |

---

## 📜 Scripts

Run inside `client/` (or from root with the `client:` prefix, e.g., `npm run client:start`):

| Script | Command | Description |
| :--- | :--- | :--- |
| `npm start` | `node ./client.js` | Starts the in-memory dev server with file watching at `http://127.0.0.1:4000`. |
| `npm run build` | `node ./client.js --build` | Creates an optimized production bundle in `client/dist/`. |
| `npm run lint` | `biome check --config-path=../biome.json ./src` | Runs Biome lint and format checks on `src/`. |
| `npm test` | `node --import tsx --import ./test/setup.ts --test "test/**/*.test.{ts,tsx}"` | Runs unit and integration tests via `node:test` with Happy DOM and SCSS stubs. |
| `npm run coverage` | `node --import tsx --import ./test/setup.ts --test --experimental-test-coverage ...` | Runs tests with V8 coverage and writes `coverage/lcov.info`. |

*Tip: Run watch mode with `npm test -- --watch` or filter tests by name with `npm test -- --test-name-pattern="Login"`.*
