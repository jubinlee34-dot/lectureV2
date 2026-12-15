import { fromBool, generateId, HttpError, isForeignKeyConstraintError, toBool } from "../lib/errors";
import type { MessageDraftRecord, SmsType } from "../types";

const VALID_MESSAGE_TYPES = new Set<SmsType>(["reminder", "confirm", "thankyou", "custom"]);

function assertMessageType(value: unknown): SmsType {
  if (typeof value === "string" && VALID_MESSAGE_TYPES.has(value as SmsType)) {
    return value as SmsType;
  }
  throw new HttpError(400, "유효하지 않은 messageType입니다. (reminder, confirm, thankyou, custom)");
}

function normalizeDraft(row: Record<string, unknown>): MessageDraftRecord {
  return {
    id: String(row.id ?? ""),
    lectureId: String(row.lecture_id ?? ""),
    userId: String(row.user_id ?? "owner"),
    messageType: assertMessageType(row.message_type),
    content: String(row.content ?? ""),
    isCleared: toBool(row.is_cleared),
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
}

function nextUpdatedAtIso(previous?: string): string {
  const nowIso = new Date().toISOString();
  if (!previous || nowIso !== previous) {
    return nowIso;
  }
  return new Date(Date.now() + 1).toISOString();
}

export async function getMessageDraft(
  db: D1Database,
  userId: string,
  lectureId: string,
  messageTypeInput: unknown
): Promise<MessageDraftRecord | null> {
  const messageType = assertMessageType(messageTypeInput);
  const row = await db
    .prepare(
      `SELECT id, lecture_id, user_id, message_type, content, is_cleared, created_at, updated_at
       FROM message_drafts
       WHERE user_id = ? AND lecture_id = ? AND message_type = ?
       LIMIT 1`
    )
    .bind(userId, lectureId, messageType)
    .first<Record<string, unknown>>();
  return row ? normalizeDraft(row) : null;
}

export async function listMessageDraftsForLecture(
  db: D1Database,
  userId: string,
  lectureId: string
): Promise<MessageDraftRecord[]> {
  const { results } = await db
    .prepare(
      `SELECT id, lecture_id, user_id, message_type, content, is_cleared, created_at, updated_at
       FROM message_drafts
       WHERE user_id = ? AND lecture_id = ?
       ORDER BY updated_at DESC`
    )
    .bind(userId, lectureId)
    .all<Record<string, unknown>>();
  return (results ?? []).map(normalizeDraft);
}

export interface SaveMessageDraftInput {
  lectureId: string;
  messageType: unknown;
  content?: string;
  isCleared?: boolean;
  expectedUpdatedAt?: string | null;
}

export async function saveMessageDraft(
  db: D1Database,
  userId: string,
  input: SaveMessageDraftInput
): Promise<MessageDraftRecord> {
  const lectureId = input.lectureId?.trim();
  if (!lectureId) {
    throw new HttpError(400, "lectureId가 필요합니다.");
  }

  const messageType = assertMessageType(input.messageType);
  const isCleared = Boolean(input.isCleared);
  const content = isCleared ? "" : String(input.content ?? "");
  const expectedUpdatedAt =
    typeof input.expectedUpdatedAt === "string" && input.expectedUpdatedAt.trim()
      ? input.expectedUpdatedAt.trim()
      : null;

  const existing = await getMessageDraft(db, userId, lectureId, messageType);

  if (expectedUpdatedAt) {
    if (!existing || existing.updatedAt !== expectedUpdatedAt) {
      throw new HttpError(409, "문자 초안이 다른 곳에서 변경되었습니다.", {
        conflict: true,
        latest: existing,
      });
    }

    const updatedAt = nextUpdatedAtIso(existing.updatedAt);
    const result = await db
      .prepare(
        `UPDATE message_drafts
         SET content = ?, is_cleared = ?, updated_at = ?
         WHERE id = ? AND user_id = ? AND lecture_id = ? AND message_type = ? AND updated_at = ?`
      )
      .bind(content, fromBool(isCleared), updatedAt, existing.id, userId, lectureId, messageType, expectedUpdatedAt)
      .run();

    if ((result.meta?.changes ?? 0) === 0) {
      const latest = await getMessageDraft(db, userId, lectureId, messageType);
      throw new HttpError(409, "문자 초안이 다른 곳에서 변경되었습니다.", {
        conflict: true,
        latest,
      });
    }

    const saved = await getMessageDraft(db, userId, lectureId, messageType);
    if (!saved) {
      throw new HttpError(500, "저장된 문자 초안을 불러오지 못했습니다.");
    }
    return saved;
  }

  // No expectedUpdatedAt: insert if absent, conflict if already exists
  if (existing) {
    throw new HttpError(409, "문자 초안이 다른 곳에서 변경되었습니다.", {
      conflict: true,
      latest: existing,
    });
  }

  const id = generateId("draft");
  const nowIso = new Date().toISOString();

  try {
    await db
      .prepare(
        `INSERT INTO message_drafts (id, lecture_id, user_id, message_type, content, is_cleared, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(id, lectureId, userId, messageType, content, fromBool(isCleared), nowIso, nowIso)
      .run();
  } catch (error) {
    if (isForeignKeyConstraintError(error)) {
      throw new HttpError(400, "연결된 강의를 찾을 수 없습니다.");
    }
    const latest = await getMessageDraft(db, userId, lectureId, messageType);
    if (latest) {
      throw new HttpError(409, "문자 초안이 다른 곳에서 변경되었습니다.", {
        conflict: true,
        latest,
      });
    }
    throw error;
  }

  const saved = await getMessageDraft(db, userId, lectureId, messageType);
  if (!saved) {
    throw new HttpError(500, "저장된 문자 초안을 불러오지 못했습니다.");
  }
  return saved;
}
