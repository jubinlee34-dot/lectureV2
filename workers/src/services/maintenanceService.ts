export const TRASH_RETENTION_DAYS = 30;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

export function getKstTodayDateString(now = new Date()): string {
  return new Date(now.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
}

export function getTrashPurgeCutoffIso(now = new Date()): string {
  return new Date(now.getTime() - TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

export async function purgeExpiredTrash(db: D1Database, userId: string): Promise<number> {
  const cutoffIso = getTrashPurgeCutoffIso();
  const result = await db
    .prepare("DELETE FROM lectures WHERE user_id = ? AND deleted_at IS NOT NULL AND deleted_at < ?")
    .bind(userId, cutoffIso)
    .run();
  return result.meta?.changes ?? 0;
}

export async function autoTransitionPastLectures(db: D1Database, userId: string): Promise<number> {
  const todayKst = getKstTodayDateString();
  const nowIso = new Date().toISOString();
  const result = await db
    .prepare(
      `UPDATE lectures
       SET workflowStage = 'after', updatedAt = ?
       WHERE user_id = ?
         AND deleted_at IS NULL
         AND workflowStage = 'before'
         AND date != ''
         AND date < ?`
    )
    .bind(nowIso, userId, todayKst)
    .run();
  return result.meta?.changes ?? 0;
}

export async function runMaintenance(
  db: D1Database,
  userId: string
): Promise<{ purgedCount: number; transitionedCount: number }> {
  const [purgedCount, transitionedCount] = await Promise.all([
    purgeExpiredTrash(db, userId),
    autoTransitionPastLectures(db, userId),
  ]);
  return { purgedCount, transitionedCount };
}
