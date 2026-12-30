import { DType } from "../../core/schema";
import { ApiSchema } from "./api";

const ServiceStatusSchema = DType.Object({
    status: DType.Union([
        DType.Literal('connected'),
        DType.Literal('disconnected')
    ])
});

const HealthServicesSchema = DType.Object({
    postgres: ServiceStatusSchema,
    nats: ServiceStatusSchema
});

export const SystemHealthSuccessSchema = ApiSchema.success(DType.Object({
    healthy: DType.Literal(true),
    timestamp: DType.Epoch(),
    services: HealthServicesSchema
}), { $id: 'SystemHealthSuccessSchema', description: 'System Health Check Success Response Schema' });

export const SystemHealthFailureSchema = ApiSchema.success(DType.Object({
    healthy: DType.Literal(false),
    timestamp: DType.Epoch(),
    services: HealthServicesSchema
}), { $id: 'SystemHealthFailureSchema', description: 'System Health Check Failure Response Schema' });

export const SystemTimeResponseSchema = ApiSchema.success(DType.Object({
    timestamp: DType.Epoch()
}), { $id: 'SystemTimeResponseSchema', description: 'System Time Response Schema' });
