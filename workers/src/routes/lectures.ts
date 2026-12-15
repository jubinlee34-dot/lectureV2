import { Hono } from "hono";
import { HttpError } from "../lib/errors";
import { requireAuth } from "../middleware/auth";
import {
  batchCreateLectures,
  createLecture,
  emptyTrash,
  listActiveLectures,
  listDeletedLectures,
  permanentlyDeleteLecture,
  restoreLecture,
  softDeleteLecture,
  updateLecture,
} from "../services/lecturesService";
import type { AppBindings } from "../types";

export const lecturesRoutes = new Hono<AppBindings>();

lecturesRoutes.use("*", requireAuth);

lecturesRoutes.get("/", async (c) => {
  const userId = c.get("user").id;
  const deletedOnly = c.req.query("deleted") === "true" || c.req.query("deleted") === "1";
  const lectures = deletedOnly
    ? await listDeletedLectures(c.env.DB, userId)
    : await listActiveLectures(c.env.DB, userId);
  return c.json({ lectures });
});

lecturesRoutes.post("/", async (c) => {
  const userId = c.get("user").id;
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "Invalid JSON body");
  }
  const lecture = await createLecture(c.env.DB, userId, body);
  return c.json({ lecture }, 201);
});

lecturesRoutes.post("/batch", async (c) => {
  const userId = c.get("user").id;
  const body = (await c.req.json().catch(() => null)) as
    | { items?: unknown; policy?: unknown }
    | unknown[]
    | null;

  const rawItems = Array.isArray(body) ? body : body?.items;
  if (!Array.isArray(rawItems)) {
    throw new HttpError(400, "items array is required");
  }

  const rawPolicy = !Array.isArray(body) && typeof body?.policy === "string" ? body.policy : "add";
  const policy = rawPolicy === "skip" || rawPolicy === "overwrite" ? rawPolicy : "add";

  const { lectures, affectedCount } = await batchCreateLectures(
    c.env.DB,
    userId,
    rawItems as Record<string, unknown>[],
    policy
  );
  return c.json({ lectures, affectedCount }, 201);
});

lecturesRoutes.delete("/trash/empty", async (c) => {
  const userId = c.get("user").id;
  const deletedCount = await emptyTrash(c.env.DB, userId);
  return c.json({ ok: true, deletedCount });
});

lecturesRoutes.patch("/:id", async (c) => {
  const userId = c.get("user").id;
  const id = c.req.param("id");
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "Invalid JSON body");
  }
  const lecture = await updateLecture(c.env.DB, userId, id, body);
  return c.json({ lecture });
});

lecturesRoutes.delete("/:id", async (c) => {
  const userId = c.get("user").id;
  const id = c.req.param("id");
  await softDeleteLecture(c.env.DB, userId, id);
  return c.json({ ok: true, id, softDeleted: true });
});

lecturesRoutes.post("/:id/restore", async (c) => {
  const userId = c.get("user").id;
  const id = c.req.param("id");
  const lecture = await restoreLecture(c.env.DB, userId, id);
  return c.json({ lecture });
});

lecturesRoutes.delete("/:id/permanent", async (c) => {
  const userId = c.get("user").id;
  const id = c.req.param("id");
  await permanentlyDeleteLecture(c.env.DB, userId, id);
  return c.json({ ok: true, id, permanentlyDeleted: true });
});
