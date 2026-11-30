import type { FastifySchema } from 'fastify';
import { Schemas } from '../../../schemas';

const TAGS = ['Authentication'];

export const RegisterSchema: FastifySchema = Schemas.route({
    tags: TAGS,
    summary: 'Register a new user',
    description: 'Creates a new user account, default settings, initial device record, and active session.',
    request: {
        body: 'AuthRegisterBodySchema'
    },
    response: {
        200: 'AuthSessionResponseSchema',
        409: 'ApiErrorSchema'
    }
});

export const LoginSchema: FastifySchema = Schemas.route({
    tags: TAGS,
    summary: 'Login user',
    description: 'Authenticates a user by username, mobile, or email and returns a session token.',
    request: {
        body: 'AuthLoginBodySchema'
    },
    response: {
        200: 'AuthSessionResponseSchema',
        401: 'ApiErrorSchema',
        403: 'ApiErrorSchema'
    }
});

export const LogoutSchema: FastifySchema = Schemas.route({
    tags: TAGS,
    summary: 'Logout user',
    description: 'Invalidates the current session token and deactivates the associated device.',
    auth: true,
    response: {
        200: 'AuthLogoutResponseSchema',
        401: 'ApiErrorSchema'
    }
});
