import { THROTTLE } from "../../../config";
import type { AuthLoginBody, AuthRegisterBody, AuthSessionResponse } from "../../../schemas";
import { createPasswordHash, createSession, deleteSession, Throttler, verifyPassword } from "../../../services";
import { createDevice, createUserWithDevice, deactivateDevice, findUserByIdentifier } from "../../../storage/db/repositories";
import { ApiException } from "../../exception";
import type { RequestMeta } from "./auth.type";

const isUniqueViolation = (error: unknown): error is { code: string; constraint_name?: string } => {
    return typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505';
};

export const registerUser = async (payload: AuthRegisterBody, meta: RequestMeta): Promise<AuthSessionResponse['data']> => {
    try {
        const passwordHash = await createPasswordHash(payload.password);

        const { user, device } = await createUserWithDevice({
            username: payload.username.trim(),
            mobile: payload.mobile.trim(),
            email: payload.email?.trim().toLowerCase(),
            passwordHash,
            name: payload.name?.trim(),
            device: {
                ...payload.device,
                ipAddress: meta.ipAddress,
                userAgent: meta.userAgent
            }
        });

        const token = await createSession(user.id, device.clientId);
        return { token, user, device };
    } catch (error) {
        if (error instanceof ApiException) throw error;
        if (isUniqueViolation(error)) {
            throw new ApiException('Username, mobile, email, or device clientId is already registered.', {
                code: 'AUTH_ALREADY_EXISTS',
                httpCode: 409
            });
        }
        throw new ApiException(error as Error, { code: 'AUTH_REGISTER_ERROR', httpCode: 500 });
    }
};

export const loginUser = async (payload: AuthLoginBody, meta: RequestMeta): Promise<AuthSessionResponse['data']> => {
    try {
        const userWithPassword = await findUserByIdentifier(payload.identifier.trim());
        if(!userWithPassword) {
            throw new ApiException('Invalid credentials.', {
                code: 'AUTH_INVALID_CREDENTIALS',
                httpCode: 401
            });
        }
        const { password: storedPassword, ...user } = userWithPassword;
        const isPasswordValid = await verifyPassword(payload.password, storedPassword);
        if (!isPasswordValid) {
            throw new ApiException('Invalid credentials.', {
                code: 'AUTH_INVALID_CREDENTIALS',
                httpCode: 401
            });
        }

        const device = await createDevice({
            userId: user.id,
            ...payload.device,
            ...meta
        });

        if (!device) {
            throw new ApiException('Device clientId is revoked or belongs to another account. Please generate a new clientId.', {
                code: 'AUTH_DEVICE_REVOKED',
                httpCode: 403
            });
        }

        const token = await createSession(user.id, device.clientId);

        if (THROTTLE.enabled) {
            Throttler.clear(payload.identifier, THROTTLE.rules.authLoginIdentifier);
        }

        return { token, user, device };
    } catch (error) {
        throw ApiException.from(error as Error, { code: 'AUTH_LOGIN_ERROR', httpCode: 500 });
    }
};

export const logoutUser = async (token: string, userId: string, clientId: string): Promise<void> => {
    await Promise.all([
        deleteSession(token),
        deactivateDevice(userId, clientId)
    ]);
};
