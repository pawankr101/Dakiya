# Server (`server/src/`)

For a new endpoint, use `add-endpoint.md` instead.
For SQL, tables, triggers, HLC writes, and query performance, read `postgres.md`.

## Call order
`controller` -> `service` -> `storage/db/repositories` -> `storage/db/pg/queries`
- Controller: read the request, call a service, `return new ApiResponse(200, data)`. Never wrap it as `{ data }` yourself.
- Service: logic and errors. No SQL.
- Repository: one-line call to a query.
- Query: SQL only.

## Schemas
Never import `@dakiya/schemas` directly outside `server/src/schemas/schemas.ts`. Always import `Schemas` and schema types from `server/src/schemas`.

## Errors and auth
```ts
throw new ApiException('Not found.', { code: 'NOTE_NOT_FOUND', httpCode: 404 });
throw ApiException.from(error as Error, { code: 'NOTE_READ_ERROR', httpCode: 500 });
```
`from` keeps an existing `ApiException` as it is, so use it in `catch` blocks.
`auth: true` in `Schemas.route()` gives `request.session.uid` (user) and `request.session.cid` (device). Take the user id from the session, never from the body.

## Database quick rules (full guide: `postgres.md`)
- Always use `PG.sql` tagged templates. Never concatenate SQL strings.
- Every insert/update of a synced row sets a new `hlc` (`Hlc.generate().toString()`); updates also set `updated_at = CURRENT_TIMESTAMP`.
- Multi-write operations go in `PG.sql.begin(async (tx) => { ... })`.
- There are no migrations: tell the user an existing database needs a manual change if you edit `storage/db/pg/queries/db.ts`.

## Not finished yet (do not treat as examples)
- `pushChanges` in `modules/sync/sync.controller.ts` is a stub.
- `PushChangesSchema` uses placeholder schemas.

## Tests
Put them in `server/test/unit/` (same path as `src/`) or `server/test/integration/<module>/`. Use `node:test` and `node:assert/strict`.

## Check
`bash .agents/skills/dakiya/scripts/verify.sh server`
