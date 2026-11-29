import type { AuthLoginBody, AuthLogoutResponse, AuthRegisterBody, AuthSessionResponse } from "../../../schemas";
import { ApiResponse } from "../../response";
import type { EndPointHandler } from "../../types";
import { loginUser, logoutUser, registerUser } from "./auth.service";

const extractBearerToken = (authHeader?: string): string | undefined => {
    if (!authHeader?.startsWith('Bearer ')) return undefined;
    return authHeader.slice(7).trim() || undefined;
};

export const register: EndPointHandler<{ Body: AuthRegisterBody }, AuthSessionResponse> = async (request) => {
    const data = await registerUser(request.body, {
        ipAddress: request.ip,
        userAgent: request.headers['user-agent']
    });
    return new ApiResponse(200, data);
};

export const login: EndPointHandler<{ Body: AuthLoginBody }, AuthSessionResponse> = async (request) => {
    const data = await loginUser(request.body, {
        ipAddress: request.ip,
        userAgent: request.headers['user-agent']
    });
    return new ApiResponse(200, data);
};

export const logout: EndPointHandler<{}, AuthLogoutResponse> = async (request) => {
    const token = extractBearerToken(request.headers.authorization);
    await logoutUser(token);
    return new ApiResponse(200, { loggedOut: true });
};
