import { Hono } from "hono";
import { signJwt, timingSafeEqual } from "../lib/crypto";
import { requireAuth } from "../middleware/auth";
import type { AppBindings } from "../types";

const OWNER_USER_ID = "owner";

export const authRoutes = new Hono<AppBindings>();

authRoutes.post("/login", async (c) => {
  const adminPassword = c.env.ADMIN_PASSWORD;
  const jwtSecret = c.env.JWT_SECRET?.trim();

  if (!adminPassword || !jwtSecret) {
    return c.json({ error: "Server authentication is not configured." }, 500);
  }

  let body: { password?: unknown };
  try {
    body = (await c.req.json()) as { password?: unknown };
  } catch {
    return c.json({ error: "Invalid JSON body" }, 400);
  }

  if (typeof body.password !== "string" || body.password.length === 0) {
    return c.json({ error: "Password is required" }, 400);
  }

  const isValid = await timingSafeEqual(body.password, adminPassword);
  if (!isValid) {
    return c.json({ error: "Invalid password" }, 401);
  }

  const token = await signJwt(OWNER_USER_ID, jwtSecret);
  return c.json({
    token,
    user: { id: OWNER_USER_ID },
  });
});

authRoutes.get("/me", requireAuth, (c) => {
  const user = c.get("user");
  return c.json({
    user: {
      id: user.id,
      role: user.role,
    },
  });
});

authRoutes.post("/logout", (c) => {
  return c.json({
    ok: true,
    message: "Logged out. Discard the JWT token on the client.",
  });
});
