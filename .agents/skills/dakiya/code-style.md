# Code style

When editing a file, match that file. These rules are for new code. Do not restyle old code.
Do not run `biome check --write` (`biome.json` uses tabs, while `src/` uses 4 spaces).

## Format
- 4 spaces in `src/`. Tabs in `test/` files.
- Semicolons. Single quotes in new files.
- `import type { X }` for types only. Node built-ins use `node:` (`node:crypto`).
- Other workspaces by package name (`@dakiya/utils`), never by relative path. Exception: in `server/` and `client/`, never import `@dakiya/schemas` directly outside `src/schemas/schemas.ts`—always import `Schemas` and schema types through `src/schemas`.

## Names
| Thing | Style | Example |
|---|---|---|
| File, folder | lowercase, `-` between words | `http-server.ts` |
| Server module file | `<feature>.<layer>.ts` | `auth.service.ts` |
| Function, variable | camelCase, function starts with a verb | `createSession` |
| Boolean | `is`, `has` prefix | `isDeleted` |
| Type, class, React component | PascalCase | `ThrottleRule` |
| Schema | PascalCase + `Schema` | `UserSchema` |
| Config object | UPPER_CASE | `THROTTLE` |
| Duration, size | unit suffix | `windowMS`, `maxBytes` |
| Error code | UPPER_SNAKE, area first | `AUTH_LOGIN_ERROR` |
| SQL column, table | snake_case | `created_at` |

## Where code goes
| Code | Folder |
|---|---|
| HTTP handling | `server/src/app/modules/<feature>/` |
| Fastify plugin | `server/src/app/plugins/` |
| Logic shared by modules | `server/src/services/` |
| SQL, cache | `server/src/storage/` |
| Environment values and limits | `server/src/config/` |
| Server-only types | `server/src/types/` |
| Helper used by client and server | `packages/utils/src/` |
| Data shapes | `packages/schemas/src/` |

- `process.env` is read only in `config/`.
- `services/` and `storage/` never import from `app/`.
- `@dakiya/schemas` is imported ONLY inside `server/src/schemas/schemas.ts` and `client/src/schemas/schemas.ts`. All other code in `server/` and `client/` must import `Schemas` and schema types via `src/schemas`.
- Every folder that exports has an `index.ts` (using `export * from './file';`, or explicit named re-exports like `export { Profile } from './profile/profile';` to match the folder). Add your file to it.
- Named exports only. No `export default`.

## Functions and objects
Module functions are arrow constants. React components use `function`.
```ts
export const extractBearerToken = (header?: string): string | undefined => { ... };
export function Login() { ... }
```
A group of related functions is one typed, frozen object:
```ts
interface Counter {
    next(): number;
}

export const Counter: Counter = /* @__PURE__ */ (() => {
    const counter: Counter = Object.create(null);
    let value = 0;

    counter.next = () => ++value;

    return Object.freeze(counter);
})();
```
Classes are for things with state and many instances, or that hold a connection. Private members use `#name`, not `private name`. If creation is async, use a `static async build()` method (see `services/nats.ts`).

## Types
- No `any`. Use `unknown` and narrow with `Guards`.
- `interface` for object shapes. `type` for unions and derived types.
- No `enum`. Use a union of strings.
- Do not hand-write a type that a schema already defines.

## Quality
- Validate input at the edge. Return early instead of nesting.
- Throw `Exception` (`ApiException` in `app/`) with a `code`. Never throw a string.
- In `catch`, wrap with `.from(error, { code })`. Never leave a `catch` empty.
- `await` every promise, or handle its errors.
- Take what you need from config by destructuring at the top of the file.

## Comments
Exported functions, classes and class members get a JSDoc block: what it does, `@param`, `@returns`, `@throws`.
In `server/`, start it with a `####` title:
```ts
/**
 * #### Verifies Password
 * Compares a password with a stored hash.
 * @param password - Plain text password.
 * @returns True if they match.
 */
```
Inside functions, comment only to explain why.
