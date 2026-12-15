import type { MiddlewareHandler } from "hono";
import type { AppBindings } from "../types";

const DEFAULT_ALLOWED_ORIGINS = [
  "http://localhost:5173",
  "http://localhost:3000",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:3000",
  "https://localhost",
  "capacitor://localhost",
  "https://lecture-v2-two.vercel.app",
];

function isVercelPreviewOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    return (
      parsed.protocol === "https:" &&
      !parsed.port &&
      parsed.hostname.endsWith(".vercel.app")
    );
  } catch {
    return false;
  }
}

function getAllowedOrigins(envOrigins?: string): Set<string> {
  const allowed = new Set(DEFAULT_ALLOWED_ORIGINS);
  if (envOrigins) {
    for (const raw of envOrigins.split(",")) {
      const trimmed = raw.trim();
      if (trimmed) {
        allowed.add(trimmed);
      }
    }
  }
  return allowed;
}

export const corsMiddleware: MiddlewareHandler<AppBindings> = async (c, next) => {
  const origin = c.req.header("Origin");
  const allowedOrigins = getAllowedOrigins(c.env.CORS_ORIGIN);
  const isAllowed = Boolean(
    origin &&
      (allowedOrigins.has("*") || allowedOrigins.has(origin) || isVercelPreviewOrigin(origin))
  );

  if (c.req.method === "OPTIONS") {
    const headers: Record<string, string> = {
      "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "86400",
      Vary: "Origin",
    };
    if (isAllowed && origin) {
      headers["Access-Control-Allow-Origin"] = origin;
    }
    return c.body(null, 204, headers);
  }

  await next();

  if (isAllowed && origin) {
    c.header("Access-Control-Allow-Origin", origin);
    c.header("Vary", "Origin");
  }
};
