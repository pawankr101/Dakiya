import type { AuthLoginBody, AuthLogoutResponse, AuthRegisterBody, AuthSessionResponse } from "../../../schemas";
import { extractBearerToken } from "../../../services";
import { ApiException } from "../../exception";
import { ApiResponse } from "../../response";
import type { EndPointHandler } from "../../types";
import { loginUser, logoutUser, registerUser } from "./auth.service";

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
    if(!token) {
        throw new ApiException("Authorization token is required.", {
            code: "AUTH_UNAUTHORIZED",
            httpCode: 401
        });
    }
    await logoutUser(token, request.session.uid, request.session.cid);
    return new ApiResponse(200, { loggedOut: true });
};
