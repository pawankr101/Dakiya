# Schemas

## Import boundary (strict)
Never import `@dakiya/schemas` directly anywhere in `server/` or `client/` except inside `server/src/schemas/schemas.ts` and `client/src/schemas/schemas.ts`.
All other files must consume validators and types through that app's `src/schemas` barrel (e.g., `import { Schemas } from '../../../schemas';` or `import type { User } from '../../schemas';`).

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
8. If it is a server table, also follow `postgres.md`.

## Available builders
`DType.String`, `Number`, `Boolean`, `Literal`, `Object`, `Array`, `Optional`, `Union`, `Intersection`, `Uuid`, `Epoch`, `Hlc`, `JsonB`, `DbTable`.
`JsonB(S)` accepts a JSON string or the object. `S` needs its own `$id`.

## The build / types reject
- `DType.Object({})` with no properties (`DNonEmptyObject`)
- `DType.Union` or `DType.Intersection` with fewer than 2 branches (`DArrayOfMin2`)
- `oneOf`, `not`, `nullable`, `patternProperties`, or any keyword outside the builders above
- `additionalProperties` with any value except `false`
- a `format` string not registered in TypeBox (or `'json-string'`)
- a regular expression with flags, such as `/a/i`
- a registry key that differs from the `$id`

## Check
```sh
bash .agents/skills/dakiya/scripts/check-schema.sh TagSchema
bash .agents/skills/dakiya/scripts/verify.sh schemas
bash .agents/skills/dakiya/scripts/verify.sh server
```
Run `verify.sh client` too if the client uses the schema.
