# Entity Schemas (`packages/schemas/src/definitions/{client,server,shared}/entities/`)

## Folder Placement
- `shared/entities/` — Enums (`options.ts`), JSONB sub-schemas (metadata, message contents, prefs), and entities identical on client and server (`MessageSchema`, `MessageExclusionSchema`, `MessageReactionSchema`).
- `server/entities/` — Cloud PostgreSQL tables (`UserSchema`, `UserSettingsSchema`, `DeviceSchema`, `UserRelationshipSchema`, `ConversationSchema`, `ConversationMemberSchema`).
- `client/entities/` — Local SQLite entities (`ProfileSchema`, `ClientUserSchema`, `ClientConversationSchema`, `ClientConversationMemberSchema`).

## `DType` Primitives (`src/core/schema.ts`)
- Primitives: `DType.String(opts?)`, `DType.Number(opts?)`, `DType.Boolean(opts?)`, `DType.Literal(val)`
- Combinators: `DType.Object(props, opts?)`, `DType.Array(item, opts?)`, `DType.Optional(schema)`, `DType.Union([a, b, ...])`, `DType.Intersection([a, b, ...])`
- Domain helpers:
  - `DType.Uuid()` — UUID v7 string (`format: 'uuid'`)
  - `DType.Epoch()` — Millisecond epoch number (`minimum: 0`)
  - `DType.Hlc()` — Base-36 HLC string (`/^[0-9a-z]{9}-[0-9a-z]{4}-[0-9a-z]{15}$/`)
  - `DType.JsonB(schemaWith$id, { default? })` — Union of `json-string` or the structured schema
  - `DType.DbTable(bodySchema, { $id })` — Intersects `{ id: Uuid, createdAt: Epoch, updatedAt: Epoch, hlc: Hlc }` with `bodySchema` (do NOT redeclare those 4 keys inside `bodySchema`)

## Discriminated Union Table Pattern
```typescript
export const ExampleSchema = DType.DbTable(DType.Intersection([
    DType.Object({
        ownerId: DType.Uuid(),
        isDeleted: DType.Boolean({ default: false })
    }),
    DType.Union([
        DType.Object({ type: DType.Literal('a'), content: DType.JsonB(ContentASchema) }),
        DType.Object({ type: DType.Literal('b'), content: DType.JsonB(ContentBSchema) })
    ])
]), { $id: 'ExampleSchema' });
```
Export union/intersection types with `export type Example = DTypeOf<typeof ExampleSchema>;`.
