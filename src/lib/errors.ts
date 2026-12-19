import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";

/**
 * Base custom API Error class with HTTP status code and optional headers/details.
 */
export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly headers?: Record<string, string>;
  public readonly details?: unknown;

  constructor(
    message: string,
    statusCode: number = 500,
    headers?: Record<string, string>,
    details?: unknown
  ) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.headers = headers;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class BadRequestError extends ApiError {
  constructor(message: string = "Bad request.", details?: unknown) {
    super(message, 400, undefined, details);
  }
}

export class UnauthorizedError extends ApiError {
  constructor(message: string = "Unauthorized. Authentication required.") {
    super(message, 401);
  }
}

export class ForbiddenError extends ApiError {
  constructor(message: string = "Forbidden. Admin privileges required.") {
    super(message, 403);
  }
}

export class NotFoundError extends ApiError {
  constructor(message: string = "Resource not found.") {
    super(message, 404);
  }
}

export class ConflictError extends ApiError {
  constructor(message: string = "Conflict.") {
    super(message, 409);
  }
}

export class RateLimitError extends ApiError {
  public readonly retryAfterSeconds: number;

  constructor(
    message: string = "Too many requests. Please wait before retrying.",
    retryAfterSeconds: number = 60
  ) {
    super(message, 429, { "Retry-After": String(retryAfterSeconds) });
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class InternalServerError extends ApiError {
  constructor(message: string = "Internal server error.") {
    super(message, 500);
  }
}

/**
 * Parses a JSON request body safely, converting malformed JSON syntax errors
 * into standardized 400 BadRequestError instances.
 */
export async function readJsonBody<T = unknown>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new BadRequestError("Malformed JSON request payload.");
    }
    throw error;
  }
}

interface ZodLikeError {
  issues: Array<{ path?: PropertyKey[]; message: string; code?: string }>;
}

function asZodError(error: unknown): ZodLikeError | null {
  if (error instanceof ZodError) {
    return error;
  }
  if (
    error instanceof Error &&
    error.name === "ZodError" &&
    Array.isArray((error as { issues?: unknown }).issues)
  ) {
    return error as unknown as ZodLikeError;
  }
  return null;
}

interface PrismaKnownLikeError {
  code: string;
  meta?: Record<string, unknown>;
}

function asPrismaKnownError(error: unknown): PrismaKnownLikeError | null {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return {
      code: error.code,
      meta: error.meta as Record<string, unknown> | undefined,
    };
  }
  if (
    error instanceof Error &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string" &&
    /^P2\d{3}$/.test((error as { code: string }).code)
  ) {
    const record = error as Error & { code: string; meta?: unknown };
    return {
      code: record.code,
      meta:
        record.meta && typeof record.meta === "object"
          ? (record.meta as Record<string, unknown>)
          : undefined,
    };
  }
  return null;
}

function isPrismaValidationError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientValidationError ||
    (error instanceof Error && error.name === "PrismaClientValidationError")
  );
}

/**
 * Global API error handler for Next.js route handlers.
 * Transforms ApiError, ZodError, malformed JSON SyntaxError, and Prisma errors
 * into standardized JSON responses, preserving message, error, status code, and headers.
 */
export function handleApiError(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json(
      {
        message: error.message,
        error: error.message,
        ...(error.details !== undefined ? { details: error.details } : {}),
      },
      {
        status: error.statusCode,
        headers: error.headers,
      }
    );
  }

  const zodError = asZodError(error);
  if (zodError) {
    const message = zodError.issues[0]?.message || "Invalid request payload.";
    return NextResponse.json(
      {
        message,
        error: message,
        details: zodError.issues,
      },
      { status: 400 }
    );
  }

  if (error instanceof SyntaxError) {
    const message = "Malformed JSON request payload.";
    return NextResponse.json(
      {
        message,
        error: message,
      },
      { status: 400 }
    );
  }

  const prismaError = asPrismaKnownError(error);
  if (prismaError) {
    if (prismaError.code === "P2002") {
      const message = "A record with the same unique value already exists.";
      return NextResponse.json(
        {
          message,
          error: message,
          details: {
            code: "P2002",
            ...(prismaError.meta?.target !== undefined
              ? { target: prismaError.meta.target }
              : {}),
          },
        },
        { status: 409 }
      );
    }

    if (prismaError.code === "P2025") {
      const message = "Requested record was not found.";
      return NextResponse.json(
        {
          message,
          error: message,
          details: { code: "P2025" },
        },
        { status: 404 }
      );
    }

    if (prismaError.code === "P2003") {
      const message = "Invalid reference: related record does not exist.";
      return NextResponse.json(
        {
          message,
          error: message,
          details: {
            code: "P2003",
            ...(prismaError.meta?.field_name !== undefined
              ? { field: prismaError.meta.field_name }
              : {}),
          },
        },
        { status: 400 }
      );
    }
  }

  if (isPrismaValidationError(error)) {
    const message = "Invalid database request parameters.";
    return NextResponse.json(
      {
        message,
        error: message,
      },
      { status: 400 }
    );
  }

  console.error("Unhandled internal server error:", error);
  return NextResponse.json(
    {
      message: "Internal server error.",
      error: "Internal server error.",
    },
    { status: 500 }
  );
}

