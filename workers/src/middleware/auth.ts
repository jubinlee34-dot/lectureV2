import type { MiddlewareHandler } from "hono";
import { timingSafeEqual, verifyJwt } from "../lib/crypto";
import type { AppBindings } from "../types";

export const OWNER_USER_ID = "owner";

function extractBearerToken(authorizationHeader?: string): string | null {
  if (!authorizationHeader) {
    return null;
  }
  const match = authorizationHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

/**
 * Validates admin JWT issued by POST /api/auth/login.
 */
export const requireAuth: MiddlewareHandler<AppBindings> = async (c, next) => {
  const jwtSecret = c.env.JWT_SECRET?.trim();
  if (!jwtSecret) {
    return c.json({ error: "Server authentication is not configured." }, 500);
  }

  const token = extractBearerToken(c.req.header("Authorization"));
  if (!token) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const payload = await verifyJwt(token, jwtSecret);
  if (!payload) {
    return c.json({ error: "Invalid or expired token" }, 401);
  }

  c.set("user", { id: OWNER_USER_ID, role: "admin" });
  await next();
};

/**
 * Validates static Bearer token for AI / MCP clients (role = "ai").
 */
export const requireAiToken: MiddlewareHandler<AppBindings> = async (c, next) => {
  const expectedToken = c.env.AI_API_TOKEN?.trim();
  if (!expectedToken) {
    return c.json({ error: "AI API token is not configured." }, 500);
  }

  const token = extractBearerToken(c.req.header("Authorization"));
  if (!token) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const matched = await timingSafeEqual(token, expectedToken);
  if (!matched) {
    return c.json({ error: "Invalid AI API token" }, 401);
  }

  c.set("user", { id: OWNER_USER_ID, role: "ai" });
  await next();
};
