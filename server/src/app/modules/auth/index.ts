import type { AppFastify, AppPlugin } from "../../types";
import { login, logout, register } from "./auth.controller";
import { LoginSchema, LogoutSchema, RegisterSchema } from "./auth.schema";

export const AuthRoutes: AppPlugin = async (fastify: AppFastify) => {
    fastify.post('/register', { schema: RegisterSchema }, register);
    fastify.post('/login', { schema: LoginSchema }, login);
    fastify.post('/logout', { schema: LogoutSchema }, logout);
};
