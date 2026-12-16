import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { UnauthorizedError } from "@/lib/auth/session";

export function apiOk<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function apiError(message: string, status = 400, details?: unknown) {
  return NextResponse.json(
    details !== undefined ? { error: message, details } : { error: message },
    { status }
  );
}

export function handleApiError(err: unknown) {
  if (err instanceof UnauthorizedError) {
    return apiError("Unauthorized", 401);
  }
  if (err instanceof ZodError) {
    return apiError("Validation failed", 400, err.flatten());
  }
  console.error("[API_ERROR]", err);
  return apiError("Internal server error", 500);
}
