# API Schema Definitions (`packages/schemas/src/definitions/apis/`)

Use `ApiSchema` from `packages/schemas/src/definitions/apis/api.ts` for all HTTP request/response contracts.

## `ApiSchema` Builders
- `ApiSchema.query(properties, { $id, description? })` — Query string object schema.
- `ApiSchema.body(properties, { $id, description? })` — Request body schema; enforces `additionalProperties: false` automatically.
- `ApiSchema.success(dataSchema, { $id, metaSchema?, pagination?, description? })` — Wraps `data` with optional `pagination: { cursor: Hlc, hasMore: boolean }` and `meta`.
- `ApiSchema.error({ $id, withValidationIssues?, description? })` — Standard error envelope (`requestId`, `code`, `message`, optional `issues`). Global error schemas `ApiErrorSchema` and `ApiErrorWithIssuesSchema` already exist in `apis/index.ts`.

## Example (`definitions/apis/<module>.ts`)
```typescript
import { DType } from "../../core";
import { ApiSchema } from "./api";

export const ExampleBodySchema = ApiSchema.body({
    title: DType.String({ minLength: 1, maxLength: 100 }),
    targetId: DType.Uuid()
}, { $id: 'ExampleBodySchema', description: 'Example request payload' });

export const ExampleResponseSchema = ApiSchema.success(DType.Object({
    saved: DType.Literal(true)
}), { $id: 'ExampleResponseSchema', pagination: false });
```

## Type Export (`src/types/apis/<module>.ts`)
```typescript
import type { DTypeOf } from '../../core';
import type { ExampleBodySchema, ExampleResponseSchema } from '../../definitions/apis/example';

export interface ExampleBody extends DTypeOf<typeof ExampleBodySchema> {}
export interface ExampleResponse extends DTypeOf<typeof ExampleResponseSchema> {}
```
Re-export from `src/definitions/apis/index.ts` and `src/types/apis/index.ts`.
