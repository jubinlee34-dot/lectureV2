import { Hono } from "hono";
import { HttpError } from "./lib/errors";
import { corsMiddleware } from "./middleware/cors";
import { authRoutes } from "./routes/auth";
import { bootstrapRoutes } from "./routes/bootstrap";
import {
  contactLogsRoutes,
  smsHistoryRoutes,
  todosRoutes,
  workTasksRoutes,
} from "./routes/children";
import { draftsRoutes } from "./routes/drafts";
import { lecturesRoutes } from "./routes/lectures";
import { mcpRoutes } from "./routes/mcp";
import { profileRoutes } from "./routes/profile";
import { proxyRoutes } from "./routes/proxy";
import type { AppBindings } from "./types";

const app = new Hono<AppBindings>();

app.use("/api/*", corsMiddleware);
app.use("/mcp*", corsMiddleware);

app.onError((err, c) => {
  if (err instanceof HttpError) {
    return c.json({ error: err.message, ...(err.extra ?? {}) }, err.status);
  }
  const message = err instanceof Error ? err.message : "Internal Server Error";
  console.error("Unhandled worker error:", message);
  return c.json({ error: message }, 500);
});

app.get("/api/health", async (c) => {
  try {
    const result = await c.env.DB.prepare("SELECT 1 AS ok").first<{ ok: number }>();
    return c.json({
      status: "ok",
      db: result?.ok === 1 ? "connected" : "unknown",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Database check failed";
    return c.json({ status: "error", db: "error", error: message }, 500);
  }
});

app.route("/api/auth", authRoutes);
app.route("/api/bootstrap", bootstrapRoutes);
app.route("/api/lectures", lecturesRoutes);
app.route("/api/todos", todosRoutes);
app.route("/api/work-tasks", workTasksRoutes);
app.route("/api/sms-history", smsHistoryRoutes);
app.route("/api/contact-logs", contactLogsRoutes);
app.route("/api/profile", profileRoutes);
app.route("/api/message-drafts", draftsRoutes);
app.route("/api", proxyRoutes);
app.route("/mcp", mcpRoutes);

app.notFound((c) => {
  return c.json({ error: "Not Found" }, 404);
});

export default app;
