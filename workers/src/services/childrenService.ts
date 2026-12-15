import {
  fromBool,
  generateId,
  HttpError,
  isForeignKeyConstraintError,
  isUniqueConstraintError,
  toBool,
} from "../lib/errors";
import type {
  ContactLogRecord,
  SmsHistoryRecord,
  TodoRecord,
  WorkTaskRecord,
} from "../types";

const ACTIVE_PARENT_FILTER =
  "(lectureId IS NULL OR lectureId = '' OR lectureId IN (SELECT id FROM lectures WHERE user_id = ? AND deleted_at IS NULL))";

// ==================== TODOS ====================

function normalizeTodo(row: Record<string, unknown>): TodoRecord {
  return {
    id: String(row.id ?? ""),
    lectureId: row.lectureId === null || row.lectureId === undefined || row.lectureId === "" ? null : String(row.lectureId),
    text: String(row.text ?? ""),
    done: toBool(row.done),
    priority: String(row.priority ?? "medium"),
    dueDate: row.dueDate === null || row.dueDate === undefined ? null : String(row.dueDate),
    createdAt: String(row.createdAt ?? new Date().toISOString()),
    user_id: String(row.user_id ?? "owner"),
  };
}

export async function listTodos(db: D1Database, userId: string, lectureId?: string): Promise<TodoRecord[]> {
  if (lectureId) {
    const { results } = await db
      .prepare(
        `SELECT * FROM todos
         WHERE user_id = ? AND lectureId = ? AND ${ACTIVE_PARENT_FILTER}
         ORDER BY createdAt DESC`
      )
      .bind(userId, lectureId, userId)
      .all<Record<string, unknown>>();
    return (results ?? []).map(normalizeTodo);
  }

  const { results } = await db
    .prepare(
      `SELECT * FROM todos
       WHERE user_id = ? AND ${ACTIVE_PARENT_FILTER}
       ORDER BY createdAt DESC`
    )
    .bind(userId, userId)
    .all<Record<string, unknown>>();
  return (results ?? []).map(normalizeTodo);
}

export async function createTodo(
  db: D1Database,
  userId: string,
  input: Record<string, unknown>
): Promise<TodoRecord> {
  const id = typeof input.id === "string" && input.id.trim() ? input.id.trim() : generateId("todo");
  const lectureId = typeof input.lectureId === "string" && input.lectureId.trim() ? input.lectureId.trim() : null;
  const text = String(input.text ?? "");
  const done = fromBool(input.done ?? false);
  const priority = String(input.priority ?? "medium");
  const dueDate = input.dueDate === undefined || input.dueDate === "" ? null : String(input.dueDate);
  const createdAt = typeof input.createdAt === "string" && input.createdAt ? input.createdAt : new Date().toISOString();

  try {
    await db
      .prepare(
        "INSERT INTO todos (id, lectureId, text, done, priority, dueDate, createdAt, user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      )
      .bind(id, lectureId, text, done, priority, dueDate, createdAt, userId)
      .run();
  } catch (error) {
    if (isForeignKeyConstraintError(error)) {
      throw new HttpError(400, "연결된 강의를 찾을 수 없습니다.");
    }
    throw error;
  }

  const row = await db
    .prepare("SELECT * FROM todos WHERE id = ? AND user_id = ?")
    .bind(id, userId)
    .first<Record<string, unknown>>();
  if (!row) throw new HttpError(500, "Failed to load created todo");
  return normalizeTodo(row);
}

export async function updateTodo(
  db: D1Database,
  userId: string,
  id: string,
  patch: Record<string, unknown>
): Promise<TodoRecord> {
  const assignments: string[] = [];
  const values: unknown[] = [];

  if (Object.prototype.hasOwnProperty.call(patch, "text")) {
    assignments.push("text = ?");
    values.push(String(patch.text ?? ""));
  }
  if (Object.prototype.hasOwnProperty.call(patch, "done")) {
    assignments.push("done = ?");
    values.push(fromBool(patch.done));
  }
  if (Object.prototype.hasOwnProperty.call(patch, "priority")) {
    assignments.push("priority = ?");
    values.push(String(patch.priority ?? "medium"));
  }
  if (Object.prototype.hasOwnProperty.call(patch, "dueDate")) {
    assignments.push("dueDate = ?");
    values.push(patch.dueDate === null || patch.dueDate === "" ? null : String(patch.dueDate));
  }
  if (Object.prototype.hasOwnProperty.call(patch, "lectureId")) {
    assignments.push("lectureId = ?");
    values.push(patch.lectureId === null || patch.lectureId === "" ? null : String(patch.lectureId));
  }

  if (assignments.length > 0) {
    values.push(id, userId);
    const result = await db
      .prepare(`UPDATE todos SET ${assignments.join(", ")} WHERE id = ? AND user_id = ?`)
      .bind(...values)
      .run();
    if ((result.meta?.changes ?? 0) === 0) {
      throw new HttpError(404, "수정할 수 있는 할 일이 없습니다.");
    }
  }

  const row = await db
    .prepare("SELECT * FROM todos WHERE id = ? AND user_id = ?")
    .bind(id, userId)
    .first<Record<string, unknown>>();
  if (!row) throw new HttpError(404, "수정할 수 있는 할 일이 없습니다.");
  return normalizeTodo(row);
}

export async function deleteTodo(db: D1Database, userId: string, id: string): Promise<void> {
  const result = await db
    .prepare("DELETE FROM todos WHERE id = ? AND user_id = ?")
    .bind(id, userId)
    .run();
  if ((result.meta?.changes ?? 0) === 0) {
    throw new HttpError(404, "삭제할 수 있는 할 일이 없습니다.");
  }
}

// ==================== WORK TASKS ====================

function normalizeWorkTask(row: Record<string, unknown>): WorkTaskRecord {
  return {
    id: String(row.id ?? ""),
    lectureId: row.lectureId === null || row.lectureId === undefined || row.lectureId === "" ? null : String(row.lectureId),
    stage: String(row.stage ?? "before"),
    category: String(row.category ?? "other"),
    text: String(row.text ?? ""),
    done: toBool(row.done),
    doneAt: row.doneAt === null || row.doneAt === undefined ? null : String(row.doneAt),
    createdAt: String(row.createdAt ?? new Date().toISOString()),
    starred: toBool(row.starred),
    user_id: String(row.user_id ?? "owner"),
  };
}

export async function listWorkTasks(
  db: D1Database,
  userId: string,
  lectureId?: string
): Promise<WorkTaskRecord[]> {
  if (lectureId) {
    const { results } = await db
      .prepare(
        `SELECT * FROM work_tasks
         WHERE user_id = ? AND lectureId = ? AND ${ACTIVE_PARENT_FILTER}
         ORDER BY createdAt ASC`
      )
      .bind(userId, lectureId, userId)
      .all<Record<string, unknown>>();
    return (results ?? []).map(normalizeWorkTask);
  }

  const { results } = await db
    .prepare(
      `SELECT * FROM work_tasks
       WHERE user_id = ? AND ${ACTIVE_PARENT_FILTER}
       ORDER BY createdAt ASC`
    )
    .bind(userId, userId)
    .all<Record<string, unknown>>();
  return (results ?? []).map(normalizeWorkTask);
}

export async function createWorkTask(
  db: D1Database,
  userId: string,
  input: Record<string, unknown>
): Promise<WorkTaskRecord> {
  const id = typeof input.id === "string" && input.id.trim() ? input.id.trim() : generateId("task");
  const lectureId = typeof input.lectureId === "string" && input.lectureId.trim() ? input.lectureId.trim() : null;
  const stage = String(input.stage ?? "before");
  const category = String(input.category ?? "other");
  const text = String(input.text ?? "");
  const done = fromBool(input.done ?? false);
  const doneAt = input.doneAt === undefined || input.doneAt === "" ? null : String(input.doneAt);
  const createdAt = typeof input.createdAt === "string" && input.createdAt ? input.createdAt : new Date().toISOString();
  const starred = fromBool(input.starred ?? false);

  try {
    await db
      .prepare(
        `INSERT INTO work_tasks (id, lectureId, stage, category, text, done, doneAt, createdAt, starred, user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(id, lectureId, stage, category, text, done, doneAt, createdAt, starred, userId)
      .run();
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, "이미 동일한 준비사항 항목이 존재합니다.", { conflict: true });
    }
    if (isForeignKeyConstraintError(error)) {
      throw new HttpError(400, "연결된 강의를 찾을 수 없습니다.");
    }
    throw error;
  }

  const row = await db
    .prepare("SELECT * FROM work_tasks WHERE id = ? AND user_id = ?")
    .bind(id, userId)
    .first<Record<string, unknown>>();
  if (!row) throw new HttpError(500, "Failed to load created work task");
  return normalizeWorkTask(row);
}

export async function batchCreateWorkTasks(
  db: D1Database,
  userId: string,
  items: Record<string, unknown>[]
): Promise<WorkTaskRecord[]> {
  const created: WorkTaskRecord[] = [];
  for (const item of items) {
    created.push(await createWorkTask(db, userId, item));
  }
  return created;
}

export async function updateWorkTask(
  db: D1Database,
  userId: string,
  id: string,
  patch: Record<string, unknown>
): Promise<WorkTaskRecord> {
  const assignments: string[] = [];
  const values: unknown[] = [];

  if (Object.prototype.hasOwnProperty.call(patch, "stage")) {
    assignments.push("stage = ?");
    values.push(String(patch.stage ?? "before"));
  }
  if (Object.prototype.hasOwnProperty.call(patch, "category")) {
    assignments.push("category = ?");
    values.push(String(patch.category ?? "other"));
  }
  if (Object.prototype.hasOwnProperty.call(patch, "text")) {
    assignments.push("text = ?");
    values.push(String(patch.text ?? ""));
  }
  if (Object.prototype.hasOwnProperty.call(patch, "done")) {
    const nextDone = fromBool(patch.done);
    assignments.push("done = ?");
    values.push(nextDone);
    if (!Object.prototype.hasOwnProperty.call(patch, "doneAt")) {
      assignments.push("doneAt = ?");
      values.push(nextDone === 1 ? new Date().toISOString() : null);
    }
  }
  if (Object.prototype.hasOwnProperty.call(patch, "doneAt")) {
    assignments.push("doneAt = ?");
    values.push(patch.doneAt === null || patch.doneAt === "" ? null : String(patch.doneAt));
  }
  if (Object.prototype.hasOwnProperty.call(patch, "starred")) {
    assignments.push("starred = ?");
    values.push(fromBool(patch.starred));
  }

  if (assignments.length > 0) {
    values.push(id, userId);
    try {
      const result = await db
        .prepare(`UPDATE work_tasks SET ${assignments.join(", ")} WHERE id = ? AND user_id = ?`)
        .bind(...values)
        .run();
      if ((result.meta?.changes ?? 0) === 0) {
        throw new HttpError(404, "수정할 수 있는 준비사항이 없습니다.");
      }
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new HttpError(409, "이미 동일한 준비사항 항목이 존재합니다.", { conflict: true });
      }
      throw error;
    }
  }

  const row = await db
    .prepare("SELECT * FROM work_tasks WHERE id = ? AND user_id = ?")
    .bind(id, userId)
    .first<Record<string, unknown>>();
  if (!row) throw new HttpError(404, "수정할 수 있는 준비사항이 없습니다.");
  return normalizeWorkTask(row);
}

export async function deleteWorkTask(db: D1Database, userId: string, id: string): Promise<void> {
  const result = await db
    .prepare("DELETE FROM work_tasks WHERE id = ? AND user_id = ?")
    .bind(id, userId)
    .run();
  if ((result.meta?.changes ?? 0) === 0) {
    throw new HttpError(404, "삭제할 수 있는 준비사항이 없습니다.");
  }
}

// ==================== SMS HISTORY ====================

function normalizeSmsHistory(row: Record<string, unknown>): SmsHistoryRecord {
  return {
    id: String(row.id ?? ""),
    lectureId: row.lectureId === null || row.lectureId === undefined || row.lectureId === "" ? null : String(row.lectureId),
    type: String(row.type ?? "custom"),
    recipient: String(row.recipient ?? ""),
    content: String(row.content ?? ""),
    sentAt: String(row.sentAt ?? new Date().toISOString()),
    user_id: String(row.user_id ?? "owner"),
  };
}

export async function listSmsHistory(
  db: D1Database,
  userId: string,
  lectureId?: string
): Promise<SmsHistoryRecord[]> {
  if (lectureId) {
    const { results } = await db
      .prepare(
        `SELECT * FROM sms_history
         WHERE user_id = ? AND lectureId = ? AND ${ACTIVE_PARENT_FILTER}
         ORDER BY sentAt DESC`
      )
      .bind(userId, lectureId, userId)
      .all<Record<string, unknown>>();
    return (results ?? []).map(normalizeSmsHistory);
  }

  const { results } = await db
    .prepare(
      `SELECT * FROM sms_history
       WHERE user_id = ? AND ${ACTIVE_PARENT_FILTER}
       ORDER BY sentAt DESC`
    )
    .bind(userId, userId)
    .all<Record<string, unknown>>();
  return (results ?? []).map(normalizeSmsHistory);
}

export async function createSmsHistory(
  db: D1Database,
  userId: string,
  input: Record<string, unknown>
): Promise<SmsHistoryRecord> {
  const id = typeof input.id === "string" && input.id.trim() ? input.id.trim() : generateId("sms");
  const lectureId = typeof input.lectureId === "string" && input.lectureId.trim() ? input.lectureId.trim() : null;
  const type = String(input.type ?? "custom");
  const recipient = String(input.recipient ?? "");
  const content = String(input.content ?? "");
  const sentAt = typeof input.sentAt === "string" && input.sentAt ? input.sentAt : new Date().toISOString();

  try {
    await db
      .prepare(
        "INSERT INTO sms_history (id, lectureId, type, recipient, content, sentAt, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)"
      )
      .bind(id, lectureId, type, recipient, content, sentAt, userId)
      .run();
  } catch (error) {
    if (isForeignKeyConstraintError(error)) {
      throw new HttpError(400, "연결된 강의를 찾을 수 없습니다.");
    }
    throw error;
  }

  const row = await db
    .prepare("SELECT * FROM sms_history WHERE id = ? AND user_id = ?")
    .bind(id, userId)
    .first<Record<string, unknown>>();
  if (!row) throw new HttpError(500, "Failed to load created sms history");
  return normalizeSmsHistory(row);
}

export async function deleteSmsHistory(db: D1Database, userId: string, id: string): Promise<void> {
  const result = await db
    .prepare("DELETE FROM sms_history WHERE id = ? AND user_id = ?")
    .bind(id, userId)
    .run();
  if ((result.meta?.changes ?? 0) === 0) {
    throw new HttpError(404, "삭제할 수 있는 SMS 이력이 없습니다.");
  }
}

// ==================== LECTURE CONTACT LOGS ====================

function normalizeContactLog(row: Record<string, unknown>): ContactLogRecord {
  return {
    id: String(row.id ?? ""),
    lectureId: row.lectureId === null || row.lectureId === undefined || row.lectureId === "" ? null : String(row.lectureId),
    channel: String(row.channel ?? "other"),
    topic: String(row.topic ?? "general"),
    title: String(row.title ?? ""),
    content: String(row.content ?? ""),
    contactName: String(row.contactName ?? ""),
    contactValue: String(row.contactValue ?? ""),
    important: toBool(row.important),
    occurredAt: String(row.occurredAt ?? new Date().toISOString()),
    createdAt: String(row.createdAt ?? new Date().toISOString()),
    updatedAt: row.updatedAt === null || row.updatedAt === undefined ? null : String(row.updatedAt),
    user_id: String(row.user_id ?? "owner"),
  };
}

export async function listContactLogs(
  db: D1Database,
  userId: string,
  lectureId?: string
): Promise<ContactLogRecord[]> {
  if (lectureId) {
    const { results } = await db
      .prepare(
        `SELECT * FROM lecture_contact_logs
         WHERE user_id = ? AND lectureId = ? AND ${ACTIVE_PARENT_FILTER}
         ORDER BY occurredAt DESC`
      )
      .bind(userId, lectureId, userId)
      .all<Record<string, unknown>>();
    return (results ?? []).map(normalizeContactLog);
  }

  const { results } = await db
    .prepare(
      `SELECT * FROM lecture_contact_logs
       WHERE user_id = ? AND ${ACTIVE_PARENT_FILTER}
       ORDER BY occurredAt DESC`
    )
    .bind(userId, userId)
    .all<Record<string, unknown>>();
  return (results ?? []).map(normalizeContactLog);
}

export async function createContactLog(
  db: D1Database,
  userId: string,
  input: Record<string, unknown>
): Promise<ContactLogRecord> {
  const nowIso = new Date().toISOString();
  const id = typeof input.id === "string" && input.id.trim() ? input.id.trim() : generateId("log");
  const lectureId = typeof input.lectureId === "string" && input.lectureId.trim() ? input.lectureId.trim() : null;
  const channel = String(input.channel ?? "other");
  const topic = String(input.topic ?? "general");
  const title = String(input.title ?? "");
  const content = String(input.content ?? "");
  const contactName = String(input.contactName ?? "");
  const contactValue = String(input.contactValue ?? "");
  const important = fromBool(input.important ?? false);
  const occurredAt = typeof input.occurredAt === "string" && input.occurredAt ? input.occurredAt : nowIso;
  const createdAt = typeof input.createdAt === "string" && input.createdAt ? input.createdAt : nowIso;

  try {
    await db
      .prepare(
        `INSERT INTO lecture_contact_logs
         (id, lectureId, channel, topic, title, content, contactName, contactValue, important, occurredAt, createdAt, updatedAt, user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`
      )
      .bind(
        id,
        lectureId,
        channel,
        topic,
        title,
        content,
        contactName,
        contactValue,
        important,
        occurredAt,
        createdAt,
        userId
      )
      .run();
  } catch (error) {
    if (isForeignKeyConstraintError(error)) {
      throw new HttpError(400, "연결된 강의를 찾을 수 없습니다.");
    }
    throw error;
  }

  const row = await db
    .prepare("SELECT * FROM lecture_contact_logs WHERE id = ? AND user_id = ?")
    .bind(id, userId)
    .first<Record<string, unknown>>();
  if (!row) throw new HttpError(500, "Failed to load created contact log");
  return normalizeContactLog(row);
}

export async function updateContactLog(
  db: D1Database,
  userId: string,
  id: string,
  patch: Record<string, unknown>
): Promise<ContactLogRecord> {
  const assignments: string[] = [];
  const values: unknown[] = [];

  const textFields = ["channel", "topic", "title", "content", "contactName", "contactValue", "occurredAt"] as const;
  for (const field of textFields) {
    if (Object.prototype.hasOwnProperty.call(patch, field) && patch[field] !== undefined) {
      assignments.push(`${field} = ?`);
      values.push(String(patch[field] ?? ""));
    }
  }
  if (Object.prototype.hasOwnProperty.call(patch, "important")) {
    assignments.push("important = ?");
    values.push(fromBool(patch.important));
  }

  assignments.push("updatedAt = ?");
  values.push(new Date().toISOString());

  values.push(id, userId);
  const result = await db
    .prepare(`UPDATE lecture_contact_logs SET ${assignments.join(", ")} WHERE id = ? AND user_id = ?`)
    .bind(...values)
    .run();

  if ((result.meta?.changes ?? 0) === 0) {
    throw new HttpError(404, "수정할 수 있는 소통 기록이 없습니다.");
  }

  const row = await db
    .prepare("SELECT * FROM lecture_contact_logs WHERE id = ? AND user_id = ?")
    .bind(id, userId)
    .first<Record<string, unknown>>();
  if (!row) throw new HttpError(404, "수정할 수 있는 소통 기록이 없습니다.");
  return normalizeContactLog(row);
}

export async function deleteContactLog(db: D1Database, userId: string, id: string): Promise<void> {
  const result = await db
    .prepare("DELETE FROM lecture_contact_logs WHERE id = ? AND user_id = ?")
    .bind(id, userId)
    .run();
  if ((result.meta?.changes ?? 0) === 0) {
    throw new HttpError(404, "삭제할 수 있는 소통 기록이 없습니다.");
  }
}
