import { Hlc } from '@dakiya/utils';
import type { Device, User } from '../../../../schemas';
import { PG } from '../connection';

export interface CreateUserInput {
    username: string;
    mobile: string;
    email?: string;
    passwordHash: string;
    name?: string;
    device: {
        clientId: string;
        platform: Device['platform'];
        deviceName?: string;
        osName?: string;
        appVersion?: string;
        userAgent?: string;
        ipAddress?: string;
        fcmToken?: string;
    };
}

export interface CreateDeviceInput {
    userId: string;
    clientId: string;
    platform: Device['platform'];
    deviceName?: string;
    osName?: string;
    appVersion?: string;
    userAgent?: string;
    ipAddress?: string;
    fcmToken?: string;
}

export type UserWithPassword = User & { password?: string };

export const createUserWithDeviceQuery = async (input: CreateUserInput): Promise<{ user: User; device: Device }> => {
    return PG.sql.begin(async (tx) => {
        const hlc = Hlc.generate().toString();

        const [user] = await tx<User[]>`
            INSERT INTO users (username, mobile, email, password, name, hlc)
            VALUES (
                ${input.username},
                ${input.mobile},
                ${input.email ?? null},
                ${input.passwordHash},
                ${input.name ?? null},
                ${hlc}
            )
            RETURNING
                id, username, mobile, email, name, dob, gender, country,
                is_verified, dp, bio, is_deleted, deleted_at,
                created_at, updated_at, hlc
        `;

        await tx`
            INSERT INTO user_settings (user_id, last_active_at, hlc)
            VALUES (${user.id}, CURRENT_TIMESTAMP, ${hlc})
        `;

        const { device: d } = input;
        const [device] = await tx<Device[]>`
            INSERT INTO devices (
                user_id, client_id, device_name, platform, os_name,
                app_version, user_agent, ip_address, fcm_token,
                last_active_at, hlc
            )
            VALUES (
                ${user.id},
                ${d.clientId},
                ${d.deviceName ?? null},
                ${d.platform},
                ${d.osName ?? null},
                ${d.appVersion ?? null},
                ${d.userAgent ?? null},
                ${d.ipAddress ?? null},
                ${d.fcmToken ?? null},
                CURRENT_TIMESTAMP,
                ${hlc}
            )
            RETURNING *
        `;

        return { user, device };
    });
};

export const findUserByIdentifierQuery = async (identifier: string): Promise<UserWithPassword | null> => {
    const [user] = await PG.sql<UserWithPassword[]>`
        SELECT
            id, username, mobile, email, password, name, dob, gender, country,
            is_verified, dp, bio, is_deleted, deleted_at,
            created_at, updated_at, hlc
        FROM users
        WHERE is_deleted = FALSE
          AND (username = ${identifier} OR mobile = ${identifier} OR email = ${identifier})
        LIMIT 1
    `;
    return user ?? null;
};

export const createDeviceQuery = async (input: CreateDeviceInput): Promise<Device | undefined> => {
    const hlc = Hlc.generate().toString();

    const [device] = await PG.sql<Device[]>`
        INSERT INTO devices (
            user_id, client_id, device_name, platform, os_name,
            app_version, user_agent, ip_address, fcm_token,
            last_active_at, hlc
        )
        VALUES (
            ${input.userId},
            ${input.clientId},
            ${input.deviceName ?? null},
            ${input.platform},
            ${input.osName ?? null},
            ${input.appVersion ?? null},
            ${input.userAgent ?? null},
            ${input.ipAddress ?? null},
            ${input.fcmToken ?? null},
            CURRENT_TIMESTAMP,
            ${hlc}
        )
        ON CONFLICT (client_id) DO UPDATE
        SET
            device_name = EXCLUDED.device_name,
            os_name = EXCLUDED.os_name,
            app_version = EXCLUDED.app_version,
            user_agent = EXCLUDED.user_agent,
            ip_address = EXCLUDED.ip_address,
            fcm_token = EXCLUDED.fcm_token,
            last_active_at = CURRENT_TIMESTAMP,
            updated_at = CURRENT_TIMESTAMP,
            hlc = EXCLUDED.hlc
        WHERE devices.user_id = EXCLUDED.user_id AND devices.is_active = TRUE
        RETURNING *
    `;

    return device;
};

export const deactivateDeviceQuery = async (userId: string, clientId: string): Promise<void> => {
    const hlc = Hlc.generate().toString();
    await PG.sql`
        UPDATE devices
        SET
            is_active = FALSE,
            updated_at = CURRENT_TIMESTAMP,
            hlc = ${hlc}
        WHERE user_id = ${userId} AND client_id = ${clientId} AND is_active = TRUE
    `;
};
