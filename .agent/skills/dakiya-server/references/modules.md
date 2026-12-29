# Server Module Template (`server/src/app/modules/<feature>/`)

Follow the exact structure of `auth/` and `sync/` when adding a new module.

## 1. `<feature>.type.ts`
```typescript
import type { Schemas } from "../../../schemas";

export type FeatureBody = Schemas.TypeOf<'FeatureBodySchema'>;
export type FeatureResponse = Schemas.TypeOf<'FeatureResponseSchema'>;
```

## 2. `<feature>.schema.ts`
```typescript
import type { FastifySchema } from 'fastify';
import { Schemas } from '../../../schemas';

const TAGS = ['Feature'];

export const CreateFeatureSchema: FastifySchema = Schemas.route({
    tags: TAGS,
    summary: 'Create feature',
    description: 'Creates a feature record.',
    auth: true,
    request: { body: 'FeatureBodySchema' },
    response: {
        200: 'FeatureResponseSchema',
        401: 'ApiErrorSchema'
    }
});
```

## 3. `<feature>.service.ts`
```typescript
import { ApiException } from "../../exception";
import type { FeatureBody, FeatureResponse } from "./feature.type";

export const createFeatureService = async (userId: string, payload: FeatureBody): Promise<FeatureResponse['data']> => {
    try {
        // Call storage/db/repositories and services here
        return { saved: true };
    } catch (error) {
        throw ApiException.from(error as Error, { code: 'FEATURE_CREATE_ERROR', httpCode: 500 });
    }
};
```

## 4. `<feature>.controller.ts`
```typescript
import { ApiResponse } from "../../response";
import type { EndPointHandler } from "../../types";
import { createFeatureService } from "./feature.service";
import type { FeatureBody, FeatureResponse } from "./feature.type";

export const createFeature: EndPointHandler<{ Body: FeatureBody }, FeatureResponse> = async (request) => {
    const data = await createFeatureService(request.session.uid, request.body);
    return new ApiResponse(200, data);
};
```

## 5. `index.ts` & Mounting
```typescript
import { THROTTLE } from "../../../config";
import type { AppFastify, AppPlugin } from "../../types";
import { createFeature } from "./feature.controller";
import { CreateFeatureSchema } from "./feature.schema";

export const FeatureRoutes: AppPlugin = async (fastify: AppFastify) => {
    fastify.post('/', {
        schema: CreateFeatureSchema,
        config: { throttle: THROTTLE.rules.syncPush } // or define a new rule in config/throttle.ts
    }, createFeature);
};
```
Register in `server/src/app/modules/index.ts`:
`await fastify.register(FeatureRoutes, { prefix: '/feature' });`
