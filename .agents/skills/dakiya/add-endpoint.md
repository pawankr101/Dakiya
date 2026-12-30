# Add an endpoint

The example adds `POST /note`. Replace `Note`/`note` with your feature name.
Do the steps in order. To add a route to an existing module, edit its files instead of creating new ones.
If the data must be saved and there is no query for it, also follow `postgres.md`.

## 1. Schema: create `packages/schemas/src/definitions/apis/note.ts`
```ts
import { DType } from '../../core';
import { ApiSchema } from './api';

export const NoteBodySchema = ApiSchema.body({
    text: DType.String({ minLength: 1, maxLength: 500 })
}, { $id: 'NoteBodySchema', description: 'Create note payload' });

export const NoteResponseSchema = ApiSchema.success(DType.Object({
    saved: DType.Literal(true)
}), { $id: 'NoteResponseSchema', description: 'Note saved' });
```

## 2. Export schema & types
Add to `packages/schemas/src/definitions/apis/index.ts`:
```ts
export * from './note';
```
Create `packages/schemas/src/types/apis/note.ts`:
```ts
import type { DTypeOf } from '../../core';
import type { NoteBodySchema, NoteResponseSchema } from '../../definitions/apis/note';

export interface NoteBody extends DTypeOf<typeof NoteBodySchema> {}
export interface NoteResponse extends DTypeOf<typeof NoteResponseSchema> {}
```
Add to `packages/schemas/src/types/apis/index.ts`:
```ts
export * from './note';
```

## 3. Register it: edit `packages/schemas/src/core/registry.ts`
Add `NoteBodySchema` and `NoteResponseSchema` in BOTH places: the `import { ... } from '../definitions'` list and the `SCHEMA_REGISTRY` object.

## 4. Register it in the server: edit `server/src/schemas/schemas.ts`
Add `NoteBodySchemaValidator` and `NoteResponseSchemaValidator` to the `import { ... } from '@dakiya/schemas'` list.
Add to the `VALIDATORS` object:
```ts
    NoteBodySchema: NoteBodySchemaValidator,
    NoteResponseSchema: NoteResponseSchemaValidator,
```
Never import `@dakiya/schemas` directly anywhere else in `server/`—always import from `server/src/schemas`.

## 5. Create `server/src/app/modules/note/note.type.ts`
```ts
import type { Schemas } from '../../../schemas';

export type NoteBody = Schemas.TypeOf<'NoteBodySchema'>;
export type NoteResponse = Schemas.TypeOf<'NoteResponseSchema'>;
```

## 6. Create `note.schema.ts` in the same folder
```ts
import type { FastifySchema } from 'fastify';
import { Schemas } from '../../../schemas';

export const CreateNoteSchema: FastifySchema = Schemas.route({
    tags: ['Note'],
    summary: 'Create note',
    auth: true,
    request: { body: 'NoteBodySchema' },
    response: {
        200: 'NoteResponseSchema',
        401: 'ApiErrorSchema'
    }
});
```
Do not list 400, 404, 429, 500 or 503. They are added for you.

## 7. Create `note.service.ts`
```ts
import { ApiException } from '../../exception';
import type { NoteBody, NoteResponse } from './note.type';

export const createNote = async (_userId: string, _payload: NoteBody): Promise<NoteResponse['data']> => {
    try {
        // Call a function from storage/db/repositories here. No SQL in this file.
        // Remove the leading _ from a parameter when you use it.
        return { saved: true };
    } catch (error) {
        throw ApiException.from(error as Error, { code: 'NOTE_CREATE_ERROR', httpCode: 500 });
    }
};
```

## 8. Create `note.controller.ts`
```ts
import { ApiResponse } from '../../response';
import type { EndPointHandler } from '../../types';
import { createNote } from './note.service';
import type { NoteBody, NoteResponse } from './note.type';

export const create: EndPointHandler<{ Body: NoteBody }, NoteResponse> = async (request) => {
    const data = await createNote(request.session.uid, request.body);
    return new ApiResponse(200, data);
};
```

## 9. Add a rate limit: in `server/src/config/throttle.ts`, inside `THROTTLE_RULES`
```ts
    noteCreate: {
        scope: 'note:create',
        keyBy: 'user',
        max: 30,
        windowMS: 60 * 1000,
        failClosed: false
    },
```
`keyBy: 'user'` needs `auth: true`. A public route must use `keyBy: 'ip'`.

## 10. Create `server/src/app/modules/note/index.ts`
```ts
import { THROTTLE } from '../../../config';
import type { AppFastify, AppPlugin } from '../../types';
import { create } from './note.controller';
import { CreateNoteSchema } from './note.schema';

export const NoteRoutes: AppPlugin = async (fastify: AppFastify) => {
    fastify.post('/', {
        schema: CreateNoteSchema,
        config: { throttle: THROTTLE.rules.noteCreate }
    }, create);
};
```

## 11. Mount it: edit `server/src/app/modules/index.ts`
Import `NoteRoutes` from `./note`, then inside `ModuleRoutes` add:
```ts
    await fastify.register(NoteRoutes, { prefix: '/note' });
```

## 12. Check
```sh
bash .agents/skills/dakiya/scripts/check-schema.sh NoteBodySchema NoteResponseSchema
bash .agents/skills/dakiya/scripts/verify.sh server
```
