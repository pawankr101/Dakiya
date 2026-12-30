# Schemas

## Where to put it (`packages/schemas/src/definitions/`)
| Kind | Folder |
|---|---|
| Request or response | `apis/` (for a new one, follow `add-endpoint.md` steps 1 to 4) |
| Server database row | `server/entities/` |
| Client SQLite row | `client/entities/` |
| Same on both, enums, JSON columns | `shared/entities/` |

## Add or change an entity
1. Open a similar schema in the same folder and copy its style.
2. Set `$id` to exactly the constant name: `TagSchema` has `$id: 'TagSchema'`.
3. A table row uses `DbTable`, which already adds `id`, `createdAt`, `updatedAt`, `hlc`. Do not declare those four again.
```ts
export const TagSchema = DType.DbTable(DType.Object({
    ownerId: DType.Uuid(),
    label: DType.String({ maxLength: 50 }),
    color: DType.Optional(DType.String())
}), { $id: 'TagSchema' });
```
4. Export it from the folder's `index.ts`.
5. Add the type in the matching file under `packages/schemas/src/types/`:
```ts
export interface Tag extends DTypeOf<typeof TagSchema> {}
```
For a schema built with `Union` or `Intersection` of variants, use `export type X = DTypeOf<typeof XSchema>;`.
6. In `packages/schemas/src/core/registry.ts` add it to the import list AND to `SCHEMA_REGISTRY`.
7. If the server validates or returns it, add `TagSchemaValidator` to the import list and `VALIDATORS` in `server/src/schemas/schemas.ts`. If the client validates it, do the same in `client/src/schemas/schemas.ts`.
8. If it is a server table, also follow "Database" in `server.md`.

## Available builders
`DType.String`, `Number`, `Boolean`, `Literal`, `Object`, `Array`, `Optional`, `Union`, `Intersection`, `Uuid`, `Epoch`, `Hlc`, `JsonB`, `DbTable`.
`JsonB(S)` accepts a JSON string or the object. `S` needs its own `$id`.

## The build rejects
- `oneOf`, `not`, `nullable`, `patternProperties`, or any keyword outside the builders above
- `additionalProperties` with any value except `false`
- a regular expression with flags, such as `/a/i`
- a registry key that differs from the `$id`

## Check
```sh
bash .agents/skills/dakiya/scripts/check-schema.sh TagSchema
bash .agents/skills/dakiya/scripts/verify.sh server
```
Run `verify.sh client` too if the client uses the schema.
