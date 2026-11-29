import {
    type CreateDeviceInput,
    type CreateUserInput,
    createDeviceQuery,
    createUserWithDeviceQuery,
    deactivateDeviceQuery,
    findUserByIdentifierQuery
} from '../pg';

export const createUserWithDevice = (input: CreateUserInput) => createUserWithDeviceQuery(input);
export const findUserByIdentifier = (identifier: string) => findUserByIdentifierQuery(identifier);
export const createDevice = (input: CreateDeviceInput) => createDeviceQuery(input);
export const deactivateDevice = (userId: string, clientId: string) => deactivateDeviceQuery(userId, clientId);
