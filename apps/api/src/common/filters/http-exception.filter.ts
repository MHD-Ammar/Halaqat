/**
 * Global Exception Filter
 *
 * Every error leaves the API in one shape:
 *   { statusCode, code, message, messageAr, error, details?, requestId, timestamp, path }
 *
 * - `message` stays the English text the services throw (the web already reads it);
 *   `messageAr` is its Arabic, or a plain Arabic sentence for the error's kind.
 * - `code` is stable, so the web can branch without matching on wording.
 * - `requestId` matches the x-request-id header and the log line, so a user can
 *   quote it when reporting a problem.
 * - A 500 never returns the internal error text (it can hold SQL or file paths);
 *   that goes to the log only.
 */

import { STATUS_CODES } from "http";

import { failedCheckMessages } from "@halaqat/types";
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { Request, Response } from "express";
import { EntityNotFoundError, QueryFailedError } from "typeorm";

import { arabicMessage, ERROR_CODES, ErrorCode, errorCodeForStatus } from "../errors";
import { requestIdOf } from "../middleware/request-id.middleware";
import { databaseCode, databaseDetail, isInstance, stackWithCauses } from "../utils/error-log";

export interface ErrorResponse {
  statusCode: number;
  code: ErrorCode;
  message: string;
  messageAr: string;
  error: string;
  details?: unknown;
  requestId?: string;
  timestamp: string;
  path: string;
}

interface Mapped {
  statusCode: number;
  code: ErrorCode;
  message: string;
  error: string;
  details?: unknown;
}

const KNOWN_CODES = new Set<string>(Object.values(ERROR_CODES));
const isErrorCode = (v: unknown): v is ErrorCode => typeof v === "string" && KNOWN_CODES.has(v);

/** The standard reason phrase ("Not Found" for 404), as Nest's own exceptions use. */
function reasonPhrase(status: number): string {
  return STATUS_CODES[status] ?? "Error";
}

/** Only the path: a query string can carry what a user searched for (a phone number, a name). */
function pathOnly(url: string): string {
  const i = url.indexOf("?");
  return i === -1 ? url : url.slice(0, i);
}

/** The SQL a database error ran, read so that it never throws */
function queryOf(exception: QueryFailedError): string {
  try {
    return typeof exception.query === "string" ? exception.query : "";
  } catch {
    return "";
  }
}

const INTERNAL_MESSAGE = "An unexpected error occurred";


@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const requestId = requestIdOf(request);

    const mapped = this.map(exception);
    const body: ErrorResponse = {
      ...mapped,
      messageAr: arabicMessage(mapped.message, mapped.code, failedCheckMessages(mapped.code, mapped.details)),
      requestId,
      timestamp: new Date().toISOString(),
      path: request.url,
    };

    const where = `${request.method} ${pathOnly(request.url)} - ${mapped.statusCode} [${requestId ?? "-"}]`;
    if (mapped.statusCode >= 500) {
      this.logger.error(`${where}${databaseDetail(exception)}`, stackWithCauses(exception));
    } else {
      this.logger.warn(`${where} - ${mapped.message}${databaseDetail(exception)}`);
    }

    response.status(mapped.statusCode).json(body);
  }

  private map(exception: unknown): Mapped {
    if (isInstance(exception, HttpException)) return this.fromHttp(exception);

    if (isInstance(exception, QueryFailedError)) {
      const code = databaseCode(exception);
      if (code === "23505") {
        return { statusCode: HttpStatus.CONFLICT, code: ERROR_CODES.ALREADY_EXISTS, message: "A record with this value already exists", error: "Conflict" };
      }
      if (code === "23503") {
        return { statusCode: HttpStatus.BAD_REQUEST, code: ERROR_CODES.REFERENCE_NOT_FOUND, message: "Referenced record does not exist", error: "Bad Request" };
      }
      if (code === "22P02") {
        return { statusCode: HttpStatus.BAD_REQUEST, code: ERROR_CODES.INVALID_ID, message: "Invalid ID format provided", error: "Bad Request" };
      }
      if (code === "23502") {
        // A required field sent as null (an optional DTO field lets null through)
        return { statusCode: HttpStatus.BAD_REQUEST, code: ERROR_CODES.VALIDATION_FAILED, message: "Some of the submitted data is invalid", error: "Bad Request" };
      }
      if (code === "22001" || code === "22007" || ((code === "22003" || code === "22008") && /^\s*(INSERT|UPDATE)/i.test(queryOf(exception)))) {
        // Data the database can't take: text too long, a malformed date, or a
        // number or date out of range in what was being saved. Other data
        // exceptions (division by zero, overflow in a report) are our bug.
        return { statusCode: HttpStatus.BAD_REQUEST, code: ERROR_CODES.VALIDATION_FAILED, message: "Some of the submitted data is invalid", error: "Bad Request" };
      }
      if (code === "40P01" || code === "40001" || code === "55P03") {
        // Deadlock, serialization failure or lock timeout: safe to try again
        return { statusCode: HttpStatus.CONFLICT, code: ERROR_CODES.CONFLICT, message: "The data changed while saving, please try again", error: "Conflict" };
      }
      // Anything else from the database is our fault; databaseDetail() logs where
      return this.internal();
    }

    if (isInstance(exception, EntityNotFoundError)) {
      return { statusCode: HttpStatus.NOT_FOUND, code: ERROR_CODES.NOT_FOUND, message: "The requested resource was not found", error: "Not Found" };
    }

    return this.internal();
  }

  private fromHttp(exception: HttpException): Mapped {
    const statusCode = exception.getStatus();
    const raw = exception.getResponse();
    let code = errorCodeForStatus(statusCode);
    let message = exception.message;
    let error = reasonPhrase(statusCode);
    let details: unknown;

    if (typeof raw === "string") {
      message = raw;
    } else if (raw && typeof raw === "object") {
      const obj = raw as Record<string, unknown>;
      if (typeof obj.error === "string") error = obj.error;
      if (isErrorCode(obj.code)) code = obj.code;
      if (obj.details !== undefined) details = obj.details;
      if (Array.isArray(obj.message)) {
        // class-validator messages from the ValidationPipe
        code = ERROR_CODES.VALIDATION_FAILED;
        // (once each: one field's checks may share a message, and the joined text is what gets its Arabic line)
        const checks = [...new Set(obj.message as unknown[])];
        details = details ?? checks;
        message = checks.join(", ");
      } else if (typeof obj.message === "string") {
        message = obj.message;
      }
    }

    if (statusCode >= 500) return this.internal();
    return { statusCode, code, message, error, ...(details !== undefined ? { details } : {}) };
  }

  private internal(): Mapped {
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: ERROR_CODES.INTERNAL_ERROR,
      message: INTERNAL_MESSAGE,
      error: "Internal Server Error",
    };
  }
}
