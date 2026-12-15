import { THROTTLE } from "../../../config";
import type { AppFastify, AppPlugin } from "../../types";
import { login, logout, register } from "./auth.controller";
import { LoginSchema, LogoutSchema, RegisterSchema } from "./auth.schema";

const { rules: { authLoginIp, authLoginIdentifier, authRegisterIp, authLogout }} = THROTTLE;

export const AuthRoutes: AppPlugin = async (fastify: AppFastify) => {
    fastify.post('/register', {
        schema: RegisterSchema,
        config: { throttle: authRegisterIp }
    }, register);
    fastify.post('/login', {
        schema: LoginSchema,
        config: { throttle: [authLoginIp, authLoginIdentifier] }
    }, login);
    fastify.post('/logout', {
        schema: LogoutSchema,
        config: { throttle: authLogout }
    }, logout);
};
