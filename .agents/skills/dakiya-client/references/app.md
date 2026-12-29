# Client App, Styling & Testing (`client/src/app/`, `client/test/`)

## Routing (`src/app/app.route.tsx` & `app.router.tsx`)
- `AppRouter` wraps `createBrowserRouter(ROUTES)` from `react-router-dom`.
- Add new top-level routes to `ROUTES: RouteObject[]` in `src/app/app.route.tsx` and export route modules from `src/app/modules/index.ts`.

## SCSS & SCSS Modules (`client/client.js` + `src/declarations.d.ts`)
- Global styles: `*.scss` (compiled with esbuild `css` loader into `main.css`).
- Scoped styles: `*.module.scss` (compiled with esbuild `local-css` loader; default-exports class map).
- Example component with SCSS Module:
```tsx
import styles from './login.module.scss';

export function Login() {
    return <section className={styles.container}>...</section>;
}
```
- Dev mode (`npm start`): serves from in-memory `StaticFiles` cache at `http://127.0.0.1:4000` with SPA fallback to `index.html` and inline source maps.
- Prod mode (`npm run build`): compiles with `tsconfig.prod.json` to `client/dist/` (minified, tree-shaken).

## Testing Pattern (`client/test/`)
`client/test/setup.ts` automatically registers Happy DOM globals, runs `cleanup()` in `afterEach`, and intercepts `.scss`/`.module.scss` imports via `node:module` `registerHooks`.
```tsx
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { render } from '@testing-library/react';
import { MyComponent } from '../../../src/app/components/my-component/my-component';

describe('MyComponent', () => {
    it('renders expected content', () => {
        const { container } = render(<MyComponent/>);
        assert.ok(container.firstElementChild);
    });
});
```
