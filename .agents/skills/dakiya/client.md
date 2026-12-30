# Client (`client/src/`)

## Do not copy these (unfinished or broken)
- `app/modules/login/` and `app/components/login/` use MUI, which is not installed. Never import `@mui/*`.
- `services/api.ts`: `request` has an empty body. Implement it before calling it.
- `storage/`: only opens the database. No tables or queries exist.
- `utils/worker.ts`: one shared `onmessage`, so parallel calls overwrite each other.

If your task depends on one of these, tell the user.

## New page
1. Create `app/modules/<name>/<name>.tsx` and `<name>.module.scss`.
```tsx
import styles from './profile.module.scss';

export function Profile() {
    return <section className={styles.container}>Profile</section>;
}
```
2. Add `export { Profile } from './profile/profile';` to `app/modules/index.ts`.
3. In `app/app.route.tsx` add `{ path: '/profile', element: <Profile /> }` to `ROUTES`.

Reusable pieces go in `app/components/<name>/`. Global styles go in `index.scss`.
No Tailwind, no CSS-in-JS. Do not change the bundler (`client/client.js`).

## Schemas & validation
Never import `@dakiya/schemas` directly outside `client/src/schemas/schemas.ts`. Import `Schemas` and schema types from `client/src/schemas`.
To register a validator: add it to `VALIDATORS` in `schemas/schemas.ts`, call `Schemas.init()` once, then use `Schemas.getSchema('UserSchema').isValid(data)`.

## Data
Use native `fetch`. Every local change to a synced row needs `Hlc.generate().toString()`. Call `Hlc.init` once first.

## Tests
`client/test/unit/`, same path as `src/`. Use `node:test`, `node:assert/strict`, `render` from `@testing-library/react`. Copy `test/unit/app/icons.test.tsx`.

## Check
`bash .agents/skills/dakiya/scripts/verify.sh client`
