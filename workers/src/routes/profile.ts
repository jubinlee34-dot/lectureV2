import { Hono } from "hono";
import { HttpError } from "../lib/errors";
import { requireAuth } from "../middleware/auth";
import { getProfile, upsertProfile } from "../services/profileService";
import type { AppBindings } from "../types";

export const profileRoutes = new Hono<AppBindings>();

profileRoutes.use("*", requireAuth);

profileRoutes.get("/", async (c) => {
  const userId = c.get("user").id;
  const profile = await getProfile(c.env.DB, userId);
  return c.json({ profile });
});

profileRoutes.put("/", async (c) => {
  const userId = c.get("user").id;
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "Invalid JSON body");
  }
  const profile = await upsertProfile(c.env.DB, userId, body);
  return c.json({ profile });
});
