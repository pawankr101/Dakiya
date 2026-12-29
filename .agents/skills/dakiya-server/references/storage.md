# Server Storage & Sync Layer (`server/src/storage/`)

## Layering
- `storage/db/pg/connection.ts` — PostgreSQL connection management.
- `storage/db/pg/queries/` — Raw SQL query modules (`db.ts`, `auth.ts`, `sync.ts`).
- `storage/db/repositories/` — Data access repositories (`auth.ts`, `sync.ts`) consumed by `app/modules/*/*.service.ts`.
- `storage/cache/cache.ts` — NATS KV in-memory cache for sessions and real-time state.

Services must call **repositories**, never raw PG queries directly.

## Core Data Invariants (`docs/database-design.txt`)
- **Audit & Sync Columns:** Every entity table carries immutable `id` (UUID v7), `created_at`, `updated_at`, and `hlc` (Hybrid Logical Clock string used for sync deltas).
- **Tombstoning:** Soft-deleted rows (`is_deleted = true`) and inactive memberships (`is_active = false`) are categorized into `deleted: string[]` during sync pull (`sync.service.ts`).
- **PostgreSQL Unique Violations:** Check error code `'23505'` and map to `ApiException(..., { code: '...', httpCode: 409 })`.
- **Devices:** `is_active` is a one-way revocable flag—once `false`, it cannot be toggled back to `true`.
- **Messages:** Versioned by `UNIQUE(root_id, version)` starting at `0`. Once a `type: 'delete'` version exists for a `root_id`, no new versions may be appended. Content JSONB max size is 128 KB.
- **Message Exclusions:** Self-delete (`deleted_for === deleted_by`) always succeeds; moderation requires strict role rank (`owner: 3 > admin: 2 > member: 1`) and never hides a message from its original sender.
