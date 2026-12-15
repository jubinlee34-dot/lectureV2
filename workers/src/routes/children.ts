import { Hono } from "hono";
import { HttpError } from "../lib/errors";
import { requireAuth } from "../middleware/auth";
import {
  batchCreateWorkTasks,
  createContactLog,
  createSmsHistory,
  createTodo,
  createWorkTask,
  deleteContactLog,
  deleteSmsHistory,
  deleteTodo,
  deleteWorkTask,
  listContactLogs,
  listSmsHistory,
  listTodos,
  listWorkTasks,
  updateContactLog,
  updateTodo,
  updateWorkTask,
} from "../services/childrenService";
import type { AppBindings } from "../types";

async function parseObjectBody(c: { req: { json: () => Promise<unknown> } }): Promise<Record<string, unknown>> {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "Invalid JSON body");
  }
  return body as Record<string, unknown>;
}

// ==================== TODOS ====================
export const todosRoutes = new Hono<AppBindings>();
todosRoutes.use("*", requireAuth);

todosRoutes.get("/", async (c) => {
  const userId = c.get("user").id;
  const lectureId = c.req.query("lectureId") || undefined;
  const todos = await listTodos(c.env.DB, userId, lectureId);
  return c.json({ todos });
});

todosRoutes.post("/", async (c) => {
  const userId = c.get("user").id;
  const body = await parseObjectBody(c);
  const todo = await createTodo(c.env.DB, userId, body);
  return c.json({ todo }, 201);
});

todosRoutes.patch("/:id", async (c) => {
  const userId = c.get("user").id;
  const body = await parseObjectBody(c);
  const todo = await updateTodo(c.env.DB, userId, c.req.param("id"), body);
  return c.json({ todo });
});

todosRoutes.delete("/:id", async (c) => {
  const userId = c.get("user").id;
  await deleteTodo(c.env.DB, userId, c.req.param("id"));
  return c.json({ ok: true, id: c.req.param("id") });
});

// ==================== WORK TASKS ====================
export const workTasksRoutes = new Hono<AppBindings>();
workTasksRoutes.use("*", requireAuth);

workTasksRoutes.get("/", async (c) => {
  const userId = c.get("user").id;
  const lectureId = c.req.query("lectureId") || undefined;
  const workTasks = await listWorkTasks(c.env.DB, userId, lectureId);
  return c.json({ workTasks });
});

workTasksRoutes.post("/", async (c) => {
  const userId = c.get("user").id;
  const body = await parseObjectBody(c);
  const workTask = await createWorkTask(c.env.DB, userId, body);
  return c.json({ workTask }, 201);
});

workTasksRoutes.post("/batch", async (c) => {
  const userId = c.get("user").id;
  const body = (await c.req.json().catch(() => null)) as { items?: unknown } | unknown[] | null;
  const rawItems = Array.isArray(body) ? body : body?.items;
  if (!Array.isArray(rawItems)) {
    throw new HttpError(400, "items array is required");
  }
  const workTasks = await batchCreateWorkTasks(
    c.env.DB,
    userId,
    rawItems as Record<string, unknown>[]
  );
  return c.json({ workTasks }, 201);
});

workTasksRoutes.patch("/:id", async (c) => {
  const userId = c.get("user").id;
  const body = await parseObjectBody(c);
  const workTask = await updateWorkTask(c.env.DB, userId, c.req.param("id"), body);
  return c.json({ workTask });
});

workTasksRoutes.delete("/:id", async (c) => {
  const userId = c.get("user").id;
  await deleteWorkTask(c.env.DB, userId, c.req.param("id"));
  return c.json({ ok: true, id: c.req.param("id") });
});

// ==================== SMS HISTORY ====================
export const smsHistoryRoutes = new Hono<AppBindings>();
smsHistoryRoutes.use("*", requireAuth);

smsHistoryRoutes.get("/", async (c) => {
  const userId = c.get("user").id;
  const lectureId = c.req.query("lectureId") || undefined;
  const smsHistory = await listSmsHistory(c.env.DB, userId, lectureId);
  return c.json({ smsHistory });
});

smsHistoryRoutes.post("/", async (c) => {
  const userId = c.get("user").id;
  const body = await parseObjectBody(c);
  const record = await createSmsHistory(c.env.DB, userId, body);
  return c.json({ smsHistory: record }, 201);
});

smsHistoryRoutes.delete("/:id", async (c) => {
  const userId = c.get("user").id;
  await deleteSmsHistory(c.env.DB, userId, c.req.param("id"));
  return c.json({ ok: true, id: c.req.param("id") });
});

// ==================== CONTACT LOGS ====================
export const contactLogsRoutes = new Hono<AppBindings>();
contactLogsRoutes.use("*", requireAuth);

contactLogsRoutes.get("/", async (c) => {
  const userId = c.get("user").id;
  const lectureId = c.req.query("lectureId") || undefined;
  const contactLogs = await listContactLogs(c.env.DB, userId, lectureId);
  return c.json({ contactLogs });
});

contactLogsRoutes.post("/", async (c) => {
  const userId = c.get("user").id;
  const body = await parseObjectBody(c);
  const contactLog = await createContactLog(c.env.DB, userId, body);
  return c.json({ contactLog }, 201);
});

contactLogsRoutes.patch("/:id", async (c) => {
  const userId = c.get("user").id;
  const body = await parseObjectBody(c);
  const contactLog = await updateContactLog(c.env.DB, userId, c.req.param("id"), body);
  return c.json({ contactLog });
});

contactLogsRoutes.delete("/:id", async (c) => {
  const userId = c.get("user").id;
  await deleteContactLog(c.env.DB, userId, c.req.param("id"));
  return c.json({ ok: true, id: c.req.param("id") });
});
