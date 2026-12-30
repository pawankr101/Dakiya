# Server (`server/src/`)

For a new endpoint, use `add-endpoint.md` instead.

## Call order
`controller` -> `service` -> `storage/db/repositories` -> `storage/db/pg/queries`
- Controller: read the request, call a service, `return new ApiResponse(200, data)`. Never wrap it as `{ data }` yourself.
- Service: logic and errors. No SQL.
- Repository: one-line call to a query.
- Query: SQL only.

## Errors and auth
```ts
throw new ApiException('Not found.', { code: 'NOTE_NOT_FOUND', httpCode: 404 });
throw ApiException.from(error as Error, { code: 'NOTE_READ_ERROR', httpCode: 500 });
```
`from` keeps an existing `ApiException` as it is, so use it in `catch` blocks.
`auth: true` in `Schemas.route()` gives `request.session.uid` (user) and `request.session.cid` (device). Take the user id from the session, never from the body.

## Database
SQL always uses the tagged template, which escapes values. Never build SQL by joining strings.
```ts
const hlc = Hlc.generate().toString();
await PG.sql`UPDATE devices SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP, hlc = ${hlc} WHERE user_id = ${userId}`;
```
- Every insert or update of a synced row sets a new `hlc`. Updates also set `updated_at`. Without this, sync misses the change.
- Several writes that must succeed together go in `PG.sql.begin(async (tx) => { ... })`.
- Tables are created in `storage/db/pg/queries/db.ts` with `CREATE TABLE IF NOT EXISTS`. Editing it does NOT change a table that already exists. There are no migrations: tell the user an existing database needs a manual change.
- Duplicate value: PostgreSQL error code `'23505'`, return HTTP 409.

## Data rules (details: `docs/database-design.txt`)
- Delete is soft: set `is_deleted = true`, or `is_active = false` for memberships and devices.
- A revoked device (`is_active = false`) is never re-activated.
- Messages are unique on `(root_id, version)`, versions start at 0. After a `delete` version, add no more versions.
- Message content is at most 128 KB.
- Hiding a message for yourself is always allowed. Moderating needs a higher role (owner > admin > member) and never hides it from its sender.

## Not finished yet (do not treat as examples)
- `pushChanges` in `modules/sync/sync.controller.ts` is a stub.
- `PushChangesSchema` uses placeholder schemas.

## Tests
Put them in `server/test/unit/` (same path as `src/`) or `server/test/integration/<module>/`. Use `node:test` and `node:assert/strict`.

## Check
`bash .agents/skills/dakiya/scripts/verify.sh server`
