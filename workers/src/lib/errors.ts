import type { ContentfulStatusCode } from "hono/utils/http-status";

export class HttpError extends Error {
  status: ContentfulStatusCode;
  extra?: Record<string, unknown>;

  constructor(status: ContentfulStatusCode, message: string, extra?: Record<string, unknown>) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.extra = extra;
  }
}

export function generateId(prefix?: string): string {
  const uuid = crypto.randomUUID().replace(/-/g, "");
  return prefix ? `${prefix}-${uuid.slice(0, 16)}` : uuid.slice(0, 21);
}

export function toBool(value: unknown): boolean {
  return value === true || value === 1 || value === "1";
}

export function fromBool(value: unknown): number {
  return value === true || value === 1 || value === "1" ? 1 : 0;
}

export function isUniqueConstraintError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return message.includes("UNIQUE constraint failed") || message.includes("SQLITE_CONSTRAINT_UNIQUE");
}

export function isForeignKeyConstraintError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return message.includes("FOREIGN KEY constraint failed") || message.includes("SQLITE_CONSTRAINT_FOREIGNKEY");
}
