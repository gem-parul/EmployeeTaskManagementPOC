import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { Request, Response } from "express";

function isMongoDuplicateKeyError(exception: unknown): boolean {
  return (
    typeof exception === "object" &&
    exception !== null &&
    "code" in exception &&
    exception.code === 11000
  );
}

function mongoDuplicateKeyDetails(exception: unknown): {
  keyPattern?: Record<string, unknown>;
  keyValue?: Record<string, unknown>;
} {
  if (typeof exception !== "object" || exception === null) return {};
  const candidate = exception as {
    keyPattern?: Record<string, unknown>;
    keyValue?: Record<string, unknown>;
  };
  return {
    keyPattern: candidate.keyPattern,
    keyValue: candidate.keyValue,
  };
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = "An unexpected error occurred";

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const payload = exception.getResponse();
      message =
        typeof payload === "string"
          ? payload
          : ((payload as { message?: string | string[] }).message ?? message);
      if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
        this.logger.error(
          JSON.stringify({
            event: "http.server-error",
            method: request.method,
            path: request.path,
            status,
          }),
        );
      }
    } else if (isMongoDuplicateKeyError(exception)) {
      status = HttpStatus.CONFLICT;
      const duplicate = mongoDuplicateKeyDetails(exception);
      if (duplicate.keyPattern?.code) {
        message = "A client council with this code already exists";
      } else if (duplicate.keyPattern?.name) {
        message = "A client council with this name already exists";
      } else if (duplicate.keyPattern?.managerIds) {
        message = "One or more managers could not be assigned";
      } else {
        message = "A record with the same unique value already exists";
      }
    } else if (
      exception instanceof Error &&
      ["ValidationError", "CastError", "StrictModeError"].includes(
        exception.name,
      )
    ) {
      status = HttpStatus.BAD_REQUEST;
      message = "Invalid data provided";
    } else {
      this.logger.error(
        JSON.stringify({
          event: "http.unhandled-error",
          method: request.method,
          path: request.path,
          errorName:
            exception instanceof Error ? exception.name : "UnknownError",
        }),
      );
    }

    response.status(status).json({
      success: false,
      statusCode: status,
      message,
      path: request.path,
      timestamp: new Date().toISOString(),
    });
  }
}
