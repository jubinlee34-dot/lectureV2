import { Hono } from "hono";
import { HttpError } from "../lib/errors";
import { requireAuth } from "../middleware/auth";
import {
  getMessageDraft,
  listMessageDraftsForLecture,
  saveMessageDraft,
} from "../services/draftsService";
import type { AppBindings } from "../types";

export const draftsRoutes = new Hono<AppBindings>();

draftsRoutes.use("*", requireAuth);

draftsRoutes.get("/", async (c) => {
  const userId = c.get("user").id;
  const lectureId = c.req.query("lectureId") || c.req.query("lecture_id") || "";
  const messageType = c.req.query("messageType") || c.req.query("message_type") || "";

  if (!lectureId.trim()) {
    throw new HttpError(400, "lectureId query parameter is required");
  }

  if (messageType) {
    const draft = await getMessageDraft(c.env.DB, userId, lectureId.trim(), messageType);
    return c.json({ draft });
  }

  const drafts = await listMessageDraftsForLecture(c.env.DB, userId, lectureId.trim());
  return c.json({ drafts });
});

draftsRoutes.put("/", async (c) => {
  const userId = c.get("user").id;
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "Invalid JSON body");
  }

  const lectureId = String(body.lectureId ?? body.lecture_id ?? "");
  const messageType = body.messageType ?? body.message_type;
  const content = typeof body.content === "string" ? body.content : "";
  const isCleared = Boolean(body.isCleared ?? body.is_cleared ?? false);
  const expectedUpdatedAt =
    typeof body.expectedUpdatedAt === "string"
      ? body.expectedUpdatedAt
      : typeof body.expected_updated_at === "string"
        ? body.expected_updated_at
        : null;

  const draft = await saveMessageDraft(c.env.DB, userId, {
    lectureId,
    messageType,
    content,
    isCleared,
    expectedUpdatedAt,
  });

  return c.json({ draft });
});
