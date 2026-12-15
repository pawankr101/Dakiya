import { THROTTLE } from "../../../config";
import type { AppFastify, AppPlugin } from "../../types";
import { pullChanges, pushChanges } from "./sync.controller";
import { PullChangesSchema, PushChangesSchema } from "./sync.schema";

const { rules: { syncPull, syncPush }} = THROTTLE;

export const SyncRoutes: AppPlugin = async (fastify: AppFastify) => {
    fastify.get('/pull', {
        schema: PullChangesSchema,
        config: { throttle: syncPull }
    }, pullChanges);
    fastify.post('/push', {
        schema: PushChangesSchema,
        config: { throttle: syncPush }
    }, pushChanges);
}
