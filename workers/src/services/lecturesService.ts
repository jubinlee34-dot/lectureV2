import { fromBool, generateId, HttpError, toBool } from "../lib/errors";
import type { LectureRecord } from "../types";

const LECTURE_WRITABLE_COLUMNS = [
  "organization",
  "title",
  "topic",
  "target",
  "date",
  "duration",
  "startTime",
  "endTime",
  "participants",
  "actualParticipants",
  "location",
  "locationName",
  "roadAddress",
  "jibunAddress",
  "locationX",
  "locationY",
  "placeMemo",
  "preparationItems",
  "requestMemo",
  "content",
  "reflection",
  "managerName",
  "managerPhone",
  "fee",
  "paymentStatus",
  "paidAmount",
  "paymentDate",
  "workflowStage",
  "reportSubmitted",
  "reportSubmittedAt",
  "satisfactionMemo",
  "improvementMemo",
  "blogWritten",
  "blogUrl",
  "afterMemo",
  "participantReaction",
  "instructorMemo",
  "memorableQuestion",
  "travelDistanceKm",
  "travelDurationMin",
  "travelUpdatedAt",
  "updatedAt",
] as const;

const BOOLEAN_COLUMNS = new Set<string>(["reportSubmitted", "blogWritten"]);

export function normalizeLectureRow(row: Record<string, unknown>): LectureRecord {
  return {
    id: String(row.id ?? ""),
    organization: String(row.organization ?? ""),
    title: String(row.title ?? ""),
    topic: String(row.topic ?? ""),
    target: String(row.target ?? ""),
    date: String(row.date ?? ""),
    duration: String(row.duration ?? ""),
    startTime: String(row.startTime ?? ""),
    endTime: String(row.endTime ?? ""),
    participants: Number(row.participants ?? 0),
    actualParticipants: row.actualParticipants === null || row.actualParticipants === undefined ? null : Number(row.actualParticipants),
    location: String(row.location ?? ""),
    locationName: String(row.locationName ?? ""),
    roadAddress: String(row.roadAddress ?? ""),
    jibunAddress: String(row.jibunAddress ?? ""),
    locationX: String(row.locationX ?? ""),
    locationY: String(row.locationY ?? ""),
    placeMemo: String(row.placeMemo ?? ""),
    preparationItems: String(row.preparationItems ?? ""),
    requestMemo: String(row.requestMemo ?? ""),
    content: String(row.content ?? ""),
    reflection: String(row.reflection ?? ""),
    managerName: String(row.managerName ?? ""),
    managerPhone: String(row.managerPhone ?? ""),
    fee: Number(row.fee ?? 0),
    paymentStatus: String(row.paymentStatus ?? "unpaid"),
    paidAmount: Number(row.paidAmount ?? 0),
    paymentDate: String(row.paymentDate ?? ""),
    workflowStage: String(row.workflowStage ?? "before"),
    reportSubmitted: toBool(row.reportSubmitted),
    reportSubmittedAt: String(row.reportSubmittedAt ?? ""),
    satisfactionMemo: String(row.satisfactionMemo ?? ""),
    improvementMemo: String(row.improvementMemo ?? ""),
    blogWritten: toBool(row.blogWritten),
    blogUrl: String(row.blogUrl ?? ""),
    afterMemo: String(row.afterMemo ?? ""),
    participantReaction: String(row.participantReaction ?? ""),
    instructorMemo: String(row.instructorMemo ?? ""),
    memorableQuestion: String(row.memorableQuestion ?? ""),
    travelDistanceKm: row.travelDistanceKm === null || row.travelDistanceKm === undefined ? null : Number(row.travelDistanceKm),
    travelDurationMin: row.travelDurationMin === null || row.travelDurationMin === undefined ? null : Number(row.travelDurationMin),
    travelUpdatedAt: row.travelUpdatedAt === null || row.travelUpdatedAt === undefined ? null : String(row.travelUpdatedAt),
    createdAt: String(row.createdAt ?? new Date().toISOString()),
    updatedAt: row.updatedAt === null || row.updatedAt === undefined ? null : String(row.updatedAt),
    deleted_at: row.deleted_at === null || row.deleted_at === undefined ? null : String(row.deleted_at),
    user_id: String(row.user_id ?? "owner"),
  };
}

function serializeValue(column: string, value: unknown): unknown {
  if (BOOLEAN_COLUMNS.has(column)) {
    return fromBool(value);
  }
  return value === undefined ? null : value;
}

export async function listActiveLectures(db: D1Database, userId: string): Promise<LectureRecord[]> {
  const { results } = await db
    .prepare("SELECT * FROM lectures WHERE user_id = ? AND deleted_at IS NULL ORDER BY createdAt DESC")
    .bind(userId)
    .all<Record<string, unknown>>();
  return (results ?? []).map(normalizeLectureRow);
}

export async function listDeletedLectures(db: D1Database, userId: string): Promise<LectureRecord[]> {
  const { results } = await db
    .prepare("SELECT * FROM lectures WHERE user_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC")
    .bind(userId)
    .all<Record<string, unknown>>();
  return (results ?? []).map(normalizeLectureRow);
}

export async function getLectureById(
  db: D1Database,
  userId: string,
  id: string
): Promise<LectureRecord | null> {
  const row = await db
    .prepare("SELECT * FROM lectures WHERE id = ? AND user_id = ?")
    .bind(id, userId)
    .first<Record<string, unknown>>();
  return row ? normalizeLectureRow(row) : null;
}

export async function createLecture(
  db: D1Database,
  userId: string,
  input: Record<string, unknown>
): Promise<LectureRecord> {
  const nowIso = new Date().toISOString();
  const id = typeof input.id === "string" && input.id.trim() ? input.id.trim() : generateId();
  const createdAt = typeof input.createdAt === "string" && input.createdAt ? input.createdAt : nowIso;

  const columns: string[] = ["id", "createdAt", "user_id"];
  const values: unknown[] = [id, createdAt, userId];

  for (const col of LECTURE_WRITABLE_COLUMNS) {
    if (Object.prototype.hasOwnProperty.call(input, col) && input[col] !== undefined) {
      columns.push(col);
      values.push(serializeValue(col, input[col]));
    } else if (col === "updatedAt") {
      columns.push(col);
      values.push(nowIso);
    }
  }

  const placeholders = columns.map(() => "?").join(", ");
  await db
    .prepare(`INSERT INTO lectures (${columns.join(", ")}) VALUES (${placeholders})`)
    .bind(...values)
    .run();

  const created = await getLectureById(db, userId, id);
  if (!created) {
    throw new HttpError(500, "Failed to load created lecture");
  }
  return created;
}

export async function batchCreateLectures(
  db: D1Database,
  userId: string,
  items: Record<string, unknown>[],
  policy: "add" | "skip" | "overwrite" = "add"
): Promise<{ lectures: LectureRecord[]; affectedCount: number }> {
  if (items.length === 0) {
    return { lectures: [], affectedCount: 0 };
  }

  const existingActive = policy === "add" ? [] : await listActiveLectures(db, userId);
  const results: LectureRecord[] = [];
  let affectedCount = 0;

  for (const item of items) {
    const duplicate =
      policy === "add"
        ? undefined
        : existingActive.find(
            (lec) => lec.date === String(item.date ?? "") && lec.title === String(item.title ?? "")
          );

    if (duplicate && policy === "skip") {
      continue;
    }

    if (duplicate && policy === "overwrite") {
      const updated = await updateLecture(db, userId, duplicate.id, item);
      results.push(updated);
      affectedCount += 1;
      continue;
    }

    const created = await createLecture(db, userId, item);
    results.push(created);
    existingActive.unshift(created);
    affectedCount += 1;
  }

  return { lectures: results, affectedCount };
}

export async function updateLecture(
  db: D1Database,
  userId: string,
  id: string,
  patch: Record<string, unknown>
): Promise<LectureRecord> {
  const existing = await getLectureById(db, userId, id);
  if (!existing) {
    throw new HttpError(404, "수정할 수 있는 강의가 없습니다.");
  }

  const effectivePatch: Record<string, unknown> = { ...patch };
  const locationChanged =
    Object.prototype.hasOwnProperty.call(patch, "location") &&
    String(patch.location ?? "") !== existing.location;

  if (
    locationChanged &&
    !Object.prototype.hasOwnProperty.call(patch, "travelDistanceKm") &&
    !Object.prototype.hasOwnProperty.call(patch, "travelDurationMin") &&
    !Object.prototype.hasOwnProperty.call(patch, "travelUpdatedAt")
  ) {
    effectivePatch.travelDistanceKm = null;
    effectivePatch.travelDurationMin = null;
    effectivePatch.travelUpdatedAt = null;
  }

  if (!Object.prototype.hasOwnProperty.call(effectivePatch, "updatedAt")) {
    effectivePatch.updatedAt = new Date().toISOString();
  }

  const assignments: string[] = [];
  const values: unknown[] = [];

  for (const col of LECTURE_WRITABLE_COLUMNS) {
    if (Object.prototype.hasOwnProperty.call(effectivePatch, col) && effectivePatch[col] !== undefined) {
      assignments.push(`${col} = ?`);
      values.push(serializeValue(col, effectivePatch[col]));
    }
  }

  if (assignments.length === 0) {
    return existing;
  }

  values.push(id, userId);
  await db
    .prepare(`UPDATE lectures SET ${assignments.join(", ")} WHERE id = ? AND user_id = ?`)
    .bind(...values)
    .run();

  const updated = await getLectureById(db, userId, id);
  if (!updated) {
    throw new HttpError(404, "수정된 강의를 찾을 수 없습니다.");
  }
  return updated;
}

export async function softDeleteLecture(db: D1Database, userId: string, id: string): Promise<void> {
  const nowIso = new Date().toISOString();
  const result = await db
    .prepare("UPDATE lectures SET deleted_at = ?, updatedAt = ? WHERE id = ? AND user_id = ? AND deleted_at IS NULL")
    .bind(nowIso, nowIso, id, userId)
    .run();

  if ((result.meta?.changes ?? 0) === 0) {
    throw new HttpError(404, "삭제할 수 있는 강의가 없습니다.");
  }
}

export async function restoreLecture(
  db: D1Database,
  userId: string,
  id: string
): Promise<LectureRecord> {
  const nowIso = new Date().toISOString();
  const result = await db
    .prepare("UPDATE lectures SET deleted_at = NULL, updatedAt = ? WHERE id = ? AND user_id = ? AND deleted_at IS NOT NULL")
    .bind(nowIso, id, userId)
    .run();

  if ((result.meta?.changes ?? 0) === 0) {
    throw new HttpError(404, "복원할 수 있는 강의가 없습니다.");
  }

  const restored = await getLectureById(db, userId, id);
  if (!restored) {
    throw new HttpError(404, "복원된 강의를 찾을 수 없습니다.");
  }
  return restored;
}

export async function permanentlyDeleteLecture(
  db: D1Database,
  userId: string,
  id: string
): Promise<void> {
  const result = await db
    .prepare("DELETE FROM lectures WHERE id = ? AND user_id = ?")
    .bind(id, userId)
    .run();

  if ((result.meta?.changes ?? 0) === 0) {
    throw new HttpError(404, "완전히 삭제할 수 있는 강의가 없습니다.");
  }
}

export async function emptyTrash(db: D1Database, userId: string): Promise<number> {
  const result = await db
    .prepare("DELETE FROM lectures WHERE user_id = ? AND deleted_at IS NOT NULL")
    .bind(userId)
    .run();
  return result.meta?.changes ?? 0;
}
