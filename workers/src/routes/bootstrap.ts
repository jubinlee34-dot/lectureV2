import { Hono } from "hono";
import { requireAuth } from "../middleware/auth";
import {
  listContactLogs,
  listSmsHistory,
  listTodos,
  listWorkTasks,
} from "../services/childrenService";
import { listActiveLectures } from "../services/lecturesService";
import { runMaintenance } from "../services/maintenanceService";
import { getProfile } from "../services/profileService";
import type { AppBindings } from "../types";

export const bootstrapRoutes = new Hono<AppBindings>();

bootstrapRoutes.use("*", requireAuth);

bootstrapRoutes.get("/", async (c) => {
  const userId = c.get("user").id;
  const maintenance = await runMaintenance(c.env.DB, userId);

  const [lectures, todos, workTasks, smsHistory, contactLogs, profile] = await Promise.all([
    listActiveLectures(c.env.DB, userId),
    listTodos(c.env.DB, userId),
    listWorkTasks(c.env.DB, userId),
    listSmsHistory(c.env.DB, userId),
    listContactLogs(c.env.DB, userId),
    getProfile(c.env.DB, userId),
  ]);

  c.header("Cache-Control", "no-store");
  return c.json({
    lectures,
    todos,
    workTasks,
    smsHistory,
    contactLogs,
    profile,
    maintenance,
  });
});
