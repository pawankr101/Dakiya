import { Exception, type ExceptionOptions, Guards, type HttpCode, type Reason } from "@dakiya/utils";

type BulkIssues = Array<{ message: string, [x:string]: string }>
type ApiExceptionOptions = ExceptionOptions & { httpCode?: HttpCode, issues?: BulkIssues };

export class ApiException extends Exception {
    readonly httpCode: HttpCode;
    readonly issues?: BulkIssues;

    constructor(reason: Reason, options?: ApiExceptionOptions) {
        const { httpCode = 500, issues, code = 'DAKIYA_API_ERROR', cause } = options ?? {};

        // Call the parent constructor with the message, code, and cause.
        super(reason, { code, cause });

        // Set the prototype explicitly. This is necessary when extending built-in classes like Error or Exception.
        Object.setPrototypeOf(this, ApiException.prototype);

        // Set the name property to the class name for better identification.
        this.name = 'ApiException';

        // Assign the httpCode to the instance, defaulting to 500 if not provided or invalid.
        this.httpCode = (Guards.isHttpCode(httpCode) ? httpCode : 500);

        // Assign the issues if they exist.
        if(issues) this.issues = issues;
    }

    static from(error: ApiException | Exception | Error, options?: ApiExceptionOptions): ApiException {
        if (error instanceof ApiException) return error;
        const { httpCode, issues, code, cause } = options ?? {};
        if (error instanceof Exception) return new ApiException(error, { code: error.code ?? code, httpCode, issues, cause: cause ?? error.cause });
        return new ApiException(error, { code, httpCode, issues, cause });
    }
}
