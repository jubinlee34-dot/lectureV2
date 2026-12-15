-- Initial D1 (SQLite) schema for lectureV2 v2.0
-- Converted from Supabase PostgreSQL baseline + soft-delete migration.
-- Single-user mode keeps user_id TEXT NOT NULL DEFAULT 'owner' for schema compatibility.

PRAGMA foreign_keys = ON;

-- ============================================================================
-- 1. lectures
-- ============================================================================
CREATE TABLE IF NOT EXISTS lectures (
  id TEXT PRIMARY KEY,
  organization TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL DEFAULT '',
  target TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL DEFAULT '',
  duration TEXT NOT NULL DEFAULT '',
  startTime TEXT DEFAULT '',
  endTime TEXT DEFAULT '',
  participants INTEGER NOT NULL DEFAULT 0,
  actualParticipants INTEGER,
  location TEXT NOT NULL DEFAULT '',
  locationName TEXT DEFAULT '',
  roadAddress TEXT DEFAULT '',
  jibunAddress TEXT DEFAULT '',
  locationX TEXT DEFAULT '',
  locationY TEXT DEFAULT '',
  placeMemo TEXT DEFAULT '',
  preparationItems TEXT DEFAULT '',
  requestMemo TEXT DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  reflection TEXT NOT NULL DEFAULT '',
  managerName TEXT NOT NULL DEFAULT '',
  managerPhone TEXT NOT NULL DEFAULT '',
  fee INTEGER NOT NULL DEFAULT 0,
  paymentStatus TEXT NOT NULL DEFAULT 'unpaid',
  paidAmount INTEGER NOT NULL DEFAULT 0,
  paymentDate TEXT DEFAULT '',
  workflowStage TEXT NOT NULL DEFAULT 'before',
  reportSubmitted INTEGER NOT NULL DEFAULT 0,
  reportSubmittedAt TEXT DEFAULT '',
  satisfactionMemo TEXT DEFAULT '',
  improvementMemo TEXT DEFAULT '',
  blogWritten INTEGER NOT NULL DEFAULT 0,
  blogUrl TEXT DEFAULT '',
  afterMemo TEXT DEFAULT '',
  participantReaction TEXT NOT NULL DEFAULT '',
  instructorMemo TEXT NOT NULL DEFAULT '',
  memorableQuestion TEXT NOT NULL DEFAULT '',
  travelDistanceKm REAL,
  travelDurationMin INTEGER,
  travelUpdatedAt TEXT,
  createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updatedAt TEXT,
  deleted_at TEXT,
  user_id TEXT NOT NULL DEFAULT 'owner',
  UNIQUE (id, user_id)
);

CREATE INDEX IF NOT EXISTS lectures_created_at_idx ON lectures (createdAt DESC);
CREATE INDEX IF NOT EXISTS lectures_user_id_idx ON lectures (user_id);
CREATE INDEX IF NOT EXISTS lectures_active_user_created_idx
  ON lectures (user_id, createdAt DESC)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS lectures_trash_user_deleted_idx
  ON lectures (user_id, deleted_at DESC)
  WHERE deleted_at IS NOT NULL;

-- ============================================================================
-- 2. todos
-- ============================================================================
CREATE TABLE IF NOT EXISTS todos (
  id TEXT PRIMARY KEY,
  lectureId TEXT REFERENCES lectures(id) ON DELETE CASCADE,
  text TEXT NOT NULL DEFAULT '',
  done INTEGER NOT NULL DEFAULT 0,
  priority TEXT NOT NULL DEFAULT 'medium',
  dueDate TEXT,
  createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  user_id TEXT NOT NULL DEFAULT 'owner'
);

CREATE INDEX IF NOT EXISTS todos_created_at_idx ON todos (createdAt DESC);
CREATE INDEX IF NOT EXISTS todos_lecture_id_idx ON todos (lectureId);
CREATE INDEX IF NOT EXISTS todos_user_id_idx ON todos (user_id);

-- ============================================================================
-- 3. work_tasks
-- ============================================================================
CREATE TABLE IF NOT EXISTS work_tasks (
  id TEXT PRIMARY KEY,
  lectureId TEXT REFERENCES lectures(id) ON DELETE CASCADE,
  stage TEXT NOT NULL DEFAULT 'before',
  category TEXT NOT NULL DEFAULT 'other',
  text TEXT NOT NULL DEFAULT '',
  done INTEGER NOT NULL DEFAULT 0,
  doneAt TEXT,
  createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  starred INTEGER NOT NULL DEFAULT 0,
  user_id TEXT NOT NULL DEFAULT 'owner'
);

CREATE INDEX IF NOT EXISTS work_tasks_lecture_id_idx ON work_tasks (lectureId);
CREATE UNIQUE INDEX IF NOT EXISTS work_tasks_lecture_stage_text_unique
  ON work_tasks (lectureId, stage, text);
CREATE INDEX IF NOT EXISTS work_tasks_user_id_idx ON work_tasks (user_id);

-- ============================================================================
-- 4. sms_history
-- ============================================================================
CREATE TABLE IF NOT EXISTS sms_history (
  id TEXT PRIMARY KEY,
  lectureId TEXT REFERENCES lectures(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'custom',
  recipient TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  sentAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  user_id TEXT NOT NULL DEFAULT 'owner'
);

CREATE INDEX IF NOT EXISTS sms_history_sent_at_idx ON sms_history (sentAt DESC);
CREATE INDEX IF NOT EXISTS sms_history_lecture_id_idx ON sms_history (lectureId);
CREATE INDEX IF NOT EXISTS sms_history_user_id_idx ON sms_history (user_id);

-- ============================================================================
-- 5. lecture_contact_logs
-- ============================================================================
CREATE TABLE IF NOT EXISTS lecture_contact_logs (
  id TEXT PRIMARY KEY,
  lectureId TEXT REFERENCES lectures(id) ON DELETE CASCADE,
  channel TEXT NOT NULL DEFAULT 'other',
  topic TEXT NOT NULL DEFAULT 'general',
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  contactName TEXT NOT NULL DEFAULT '',
  contactValue TEXT NOT NULL DEFAULT '',
  important INTEGER NOT NULL DEFAULT 0,
  occurredAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updatedAt TEXT,
  user_id TEXT NOT NULL DEFAULT 'owner'
);

CREATE INDEX IF NOT EXISTS lecture_contact_logs_lecture_id_idx ON lecture_contact_logs (lectureId);
CREATE INDEX IF NOT EXISTS lecture_contact_logs_occurred_at_idx ON lecture_contact_logs (occurredAt DESC);
CREATE INDEX IF NOT EXISTS lecture_contact_logs_important_idx ON lecture_contact_logs (important);
CREATE INDEX IF NOT EXISTS lecture_contact_logs_user_id_idx ON lecture_contact_logs (user_id);

-- ============================================================================
-- 6. instructor_profile
-- ============================================================================
CREATE TABLE IF NOT EXISTS instructor_profile (
  id TEXT PRIMARY KEY DEFAULT 'default',
  name TEXT NOT NULL DEFAULT '',
  homeAddress TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  customFields TEXT NOT NULL DEFAULT '[]',
  user_id TEXT NOT NULL DEFAULT 'owner'
);

CREATE UNIQUE INDEX IF NOT EXISTS instructor_profile_user_id_unique
  ON instructor_profile (user_id);

-- ============================================================================
-- 7. message_drafts
-- ============================================================================
CREATE TABLE IF NOT EXISTS message_drafts (
  id TEXT PRIMARY KEY,
  lecture_id TEXT NOT NULL,
  user_id TEXT NOT NULL DEFAULT 'owner',
  message_type TEXT NOT NULL CHECK (message_type IN ('reminder', 'confirm', 'thankyou', 'custom')),
  content TEXT NOT NULL DEFAULT '',
  is_cleared INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (user_id, lecture_id, message_type),
  FOREIGN KEY (lecture_id, user_id) REFERENCES lectures(id, user_id) ON DELETE CASCADE
);
