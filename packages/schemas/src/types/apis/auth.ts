import type { DTypeOf } from '../../core/schema';
import type {
    AuthLoginBodySchema,
    AuthLogoutResponseSchema,
    AuthRegisterBodySchema,
    AuthSessionResponseSchema
} from '../../definitions/apis/auth';

export interface AuthRegisterBody extends DTypeOf<typeof AuthRegisterBodySchema> {}
export interface AuthLoginBody extends DTypeOf<typeof AuthLoginBodySchema> {}
export interface AuthSessionResponse extends DTypeOf<typeof AuthSessionResponseSchema> {}
export interface AuthLogoutResponse extends DTypeOf<typeof AuthLogoutResponseSchema> {}
