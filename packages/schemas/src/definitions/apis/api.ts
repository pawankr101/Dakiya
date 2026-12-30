import { type DArray, type DBoolean, type DHlc, type DNonEmptyObject, type DObject, type DObjectOptionsWithId, type DOptional, type DProperties, type DSchema, type DSchemaWith$id, type DString, DType, type DTypeOf, type DUuid } from "../../core/schema";

export interface DApiError extends DSchemaWith$id, DObject<{
    requestId: DUuid;
    code: DString;
    message: DString;
}> {}

export interface DApiErrorWithIssues extends DSchemaWith$id, DObject<{
    requestId: DUuid;
    code: DString;
    message: DString;
    issues: DOptional<DArray<DObject<{ field: DString; message: DString }>>>;
}> {}

export interface DApiResponse<D extends DSchema, M extends DSchema = DSchema> extends DSchemaWith$id, DObject<{
    data: D;
    pagination: DOptional<DObject<{
        cursor: DHlc;
        hasMore: DBoolean;
    }>>;
    meta: DOptional<M>;
}> {}

export interface DApiQuery<P extends DProperties> extends DSchemaWith$id, DObject<P> {}
export interface DApiBody<P extends DProperties> extends DSchemaWith$id, DObject<P> {}

export interface ApiSchema {
    query<P extends DProperties>(properties: DNonEmptyObject<P>, options: DObjectOptionsWithId<DTypeOf<DApiQuery<P>>>): DApiQuery<P>;
    body<P extends DProperties>(properties: DNonEmptyObject<P>, options: DObjectOptionsWithId<DTypeOf<DApiBody<P>>>): DApiBody<P>;
    success<D extends DSchema, M extends DSchema>(dataSchema: D, options: { $id: string; metaSchema?: M; pagination?: boolean; description?: string }): DApiResponse<D, M>;
    error<W extends boolean = false>(options: { $id: string; withValidationIssues?: W; description?: string }): W extends true ? DApiErrorWithIssues : DApiError;
}

export const ApiSchema: ApiSchema = /* @__PURE__ */ (() => {
    const api: ApiSchema = Object.create(null);

    api.query = <P extends DProperties>(properties: DNonEmptyObject<P>, options: DObjectOptionsWithId<DTypeOf<DApiQuery<P>>>) => {
        return DType.Object(properties, options);
    };

    api.body = <P extends DProperties>(properties: DNonEmptyObject<P>, options: DObjectOptionsWithId<DTypeOf<DApiBody<P>>>) => {
        return DType.Object(properties, { additionalProperties: false, ...options });
    };

    api.success = <D extends DSchema, M extends DSchema>(dataSchema: D, options: { $id: string; metaSchema?: M; pagination?: boolean; description?: string }) => {
        const { $id, metaSchema, pagination = false, description = 'Success Response' } = options;
        return DType.Object({
            data: dataSchema,
            ...(pagination && { pagination: DType.Optional(DType.Object({ cursor: DType.Hlc(), hasMore: DType.Boolean() })) }),
            ...(metaSchema && { meta: DType.Optional(metaSchema) })
        }, { $id, description });
    };

    api.error = <W extends boolean = false>(options: { $id: string; withValidationIssues?: W; description?: string }): W extends true ? DApiErrorWithIssues : DApiError => {
        const { $id, withValidationIssues = false, description = 'Error Response' } = options;
        if (withValidationIssues) {
            return DType.Object({
                requestId: DType.Uuid(),
                code: DType.String(),
                message: DType.String(),
                issues: DType.Optional(
                    DType.Array(
                        DType.Object({
                            field: DType.String(),
                            message: DType.String()
                        })
                    )
                )
            }, { $id, description });
        }
        return DType.Object({
            requestId: DType.Uuid(),
            code: DType.String(),
            message: DType.String()
        }, { $id , description}) as W extends true ? DApiErrorWithIssues : DApiError;
    }

    return Object.freeze(api);
})();
