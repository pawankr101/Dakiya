import { DType } from "../../core/schema";
import { DeviceSchema, UserSchema } from "../server";
import { PlatformSchema } from "../shared";
import { ApiSchema } from "./api";

const DeviceInputSchema = DType.Object({
    clientId: DType.String({ minLength: 1, maxLength: 64 }),
    platform: PlatformSchema,
    deviceName: DType.Optional(DType.String({ maxLength: 100 })),
    osName: DType.Optional(DType.String({ maxLength: 100 })),
    appVersion: DType.Optional(DType.String({ maxLength: 50 })),
    fcmToken: DType.Optional(DType.String())
});

export const AuthRegisterBodySchema = ApiSchema.body({
    username: DType.String({ minLength: 3, maxLength: 50 }),
    mobile: DType.String({ minLength: 7, maxLength: 20 }),
    password: DType.String({ minLength: 8, maxLength: 128 }),
    email: DType.Optional(DType.String({ format: 'email', maxLength: 255 })),
    name: DType.Optional(DType.String({ maxLength: 100 })),
    device: DeviceInputSchema
}, { $id: 'AuthRegisterBodySchema', description: 'User registration payload' });

export const AuthLoginBodySchema = ApiSchema.body({
    identifier: DType.String({ minLength: 3, maxLength: 255, description: 'Username, mobile, or email' }),
    password: DType.String({ minLength: 1, maxLength: 128 }),
    device: DeviceInputSchema
}, { $id: 'AuthLoginBodySchema', description: 'User login payload' });

export const AuthSessionResponseSchema = ApiSchema.success(DType.Object({
    token: DType.String(),
    user: UserSchema,
    device: DeviceSchema
}), { $id: 'AuthSessionResponseSchema', description: 'Authenticated session response' });

export const AuthLogoutResponseSchema = ApiSchema.success(DType.Object({
    loggedOut: DType.Literal(true)
}), { $id: 'AuthLogoutResponseSchema', description: 'Logout confirmation response' });
