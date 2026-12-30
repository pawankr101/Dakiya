# PostgreSQL (`server/src/storage/db/pg/`)

Dakiya runs standalone PostgreSQL 18 via `postgres` (`postgres.js`) exposed as `PG.sql`. Do not use Supabase patterns (no RLS, no `auth.uid()`, no `anon`/`authenticated` roles). Authorization is enforced in application services via `request.session.uid` and in targeted DB triggers.

## Driver conventions (`connection.ts`)
- **Automatic camelCase:** `postgres.camel` maps `snake_case` SQL columns to/from `camelCase` JS properties automatically.
- **NULL -> `undefined`:** Outbound SQL `NULL` values are transformed to `undefined` to match `DType.Optional` in `@dakiya/schemas`.
- **Dates & timestamps:**
  - `DATE` columns stay `'YYYY-MM-DD'` strings.
  - `TIMESTAMPTZ` columns are parsed outbound to epoch milliseconds (`number`) and accept epoch ms, ISO strings, or `Date` inbound.
- **JSONB keys are NOT transformed:** `postgres.camel` only transforms column names. Always store and query JSONB keys in `camelCase` to match `@dakiya/schemas` (e.g., `readReceipts`, `fontSize`, `mediaAutoDownload`).
- **Server clock:** Use `PG.now()` for DB epoch milliseconds (used by HLC clock sync).

## Schema & DDL rules (`queries/db.ts`)
- **No migrations:** `initTables()` runs idempotently on startup using `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, and `DO $$BEGIN IF NOT EXISTS ... END$$;` blocks for enums and triggers. Editing `db.ts` does NOT alter existing tables—tell the user an existing database needs a manual `ALTER TABLE` (or a dev reset via `DAKIYA_DB_DELETE_OLD_DATABASE=true`, which is blocked when `DAKIYA_ENV=prod` and requires an interactive TTY).
- **Identifiers:** Lowercase `snake_case` for all tables, columns, enums, indexes, and triggers.
- **Primary keys:** Native Postgres 18 `UUID PRIMARY KEY DEFAULT uuidv7()`. App-generated IDs must use `getUuid(true)` from `@dakiya/utils`.
- **Standard sync columns:** Every table includes:
  - `id UUID PRIMARY KEY DEFAULT uuidv7()`
  - `created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP`
  - `updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP`
  - `hlc TEXT NOT NULL`
- **Multi-statement DDL:** Issue each `CREATE INDEX IF NOT EXISTS` in its own `await connection` call (do not batch DDL statements into one template call).
- **Enums:** Add new Postgres enums inside `createRequiredEnums()` guarded by `pg_type` existence checks.

## Data invariants & triggers

### Enforced by PostgreSQL (do not bypass; handle errors cleanly)
| Table | Constraint / Trigger | Rule |
|---|---|---|
| `users` | `trg_prevent_user_undelete` | Soft-deleted user (`is_deleted = TRUE`) can never be restored to `FALSE`. |
| `devices` | `trg_prevent_device_reactivate` | Revoked device (`is_active = FALSE`) can never be reactivated to `TRUE`. |
| `user_relationships` | `UNIQUE(owner_id, user_id)`, `CHECK (cardinality(circle_ids) <= 4)` | One row per pair; max 4 circles. |
| `conversations` | `CHECK` on `(type, metadata)` | `metadata` required for `group`/`channel`/`system`; optional for `direct`/`self`. |
| `conversation_members` | `UNIQUE(conversation_id, user_id)`, `CHECK (cardinality(label_ids) <= 4)` | One membership per pair; max 4 labels. |
| `conversation_members` | `trg_handle_owner_departure` | When an active `owner` becomes inactive (`is_active = FALSE`), auto-promotes longest-serving active `admin` (reusing `NEW.hlc`). If none: for `group`, promotes longest-serving active `member` or soft-deletes the group; for `channel`, soft-deletes the channel (never promotes a regular member). |
| `messages` | `UNIQUE(root_id, version)`, `CHECK` constraints | Versions are 0-indexed and append-only. `sender_id` required unless `type = 'system'`. `message_group_id` and `message_group_position` must both be null or both set. `pg_column_size(content) <= 131072` (128 KB max). |
| `messages` | `trg_prevent_message_after_delete` | Once a `type = 'delete'` row exists for a `root_id`, no more versions may be inserted. |
| `message_exclusions` | `UNIQUE(message_root_id, deleted_for)`, `trg_validate_message_exclusion` | Self-hide (`deleted_for = deleted_by`) always succeeds. Moderation (`deleted_for != deleted_by`) forbids hiding from original `sender_id`, requires active actor role >= `admin`, and strictly higher rank (`owner=3 > admin=2 > member=1`). |
| `message_reactions` | `UNIQUE(message_id, user_id)`, `CHECK (char_length(reaction) BETWEEN 1 AND 20)` | One row per user per message version (upsertable); soft-delete via `is_deleted`/`deleted_at`. |

### Enforced by application code (not yet in DB triggers)
- **Never expose `users.password`:** Never `SELECT *` from `users` for API or sync payloads. Always list safe columns explicitly.
- **KYC verification reset:** Modifying `name`, `dob`, `gender`, or `country` on `users` must reset `is_verified = FALSE`.
- **Labels & circles cap:** `user_settings.labels` and `user_settings.circles` JSONB arrays allow at most 8 items.
- **Soft deletes everywhere:** Use `is_deleted = TRUE` + `deleted_at = CURRENT_TIMESTAMP` (or `is_active = FALSE` + `left_at` for memberships, `is_active = FALSE` for devices).

## Query, sync & performance rules
- **Always parameterize:** Use `PG.sql\`...\`` tagged templates. Never concatenate strings into SQL. Use `PG.sql(identifier)` only for validated identifiers.
- **HLC on every write:** Every `INSERT` or `UPDATE` on a synced table must set a fresh `hlc = ${Hlc.generate().toString()}`. Every `UPDATE` must also set `updated_at = CURRENT_TIMESTAMP`. Without this, sync deltas miss the change.
- **Keyset pagination, never `OFFSET`:** Paginate sync and message feeds by `hlc` (e.g., `WHERE hlc > ${lastHlc} ORDER BY hlc ASC LIMIT${limit}`), not `OFFSET`.
- **Atomic upserts:** Use `INSERT ... ON CONFLICT (...) DO UPDATE SET ... RETURNING *` instead of `SELECT` then `INSERT/UPDATE` (eliminates race conditions on `message_reactions`, `user_relationships`, etc.).
- **No N+1 queries:** Fetch sets in one query with `WHERE col = ANY(${ids})` or `JOIN`. Batch bulk inserts with `PG.sql(rows)` instead of looping `INSERT`s.
- **Short transactions & lock order:** Group multi-write operations in `PG.sql.begin(async (tx) => { ... })`. Never perform HTTP, NATS, or slow external calls inside a transaction. When updating multiple rows in a transaction, lock them in consistent order (`ORDER BY id FOR UPDATE`) to prevent deadlocks.
- **Indexing:**
  - Every synced table queried by delta needs an `hlc` index (or composite `(scope_column, hlc)` index).
  - Always index foreign key columns used in `JOIN`s or `ON DELETE CASCADE` (Postgres does not auto-index FKs).
  - In composite indexes, put equality columns first and range/sort columns (`hlc`, `created_at`) last.
  - Use partial indexes (`WHERE is_deleted = FALSE`, `WHERE is_active = TRUE`) for hot active-only lookups, and GIN (`jsonb_path_ops` for `@>`) if querying inside JSONB.
- **Error codes:** Map Postgres `23505` (unique violation) to HTTP 409 (`ApiException`). Map trigger violations (`P0001`) and check violations (`23514`) to the appropriate 4xx `ApiException` instead of leaking raw DB errors as 500s.
- **Diagnosing slow queries:** Verify with `EXPLAIN (ANALYZE, BUFFERS)` rather than guessing which index is needed.
