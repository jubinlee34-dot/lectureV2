import { generateId } from "../lib/errors";
import type { InstructorProfileRecord } from "../types";

function parseCustomFields(raw: unknown): unknown {
  if (typeof raw !== "string") {
    return raw ?? [];
  }
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function normalizeProfile(row: Record<string, unknown>): InstructorProfileRecord {
  return {
    id: String(row.id ?? "default"),
    name: String(row.name ?? ""),
    homeAddress: String(row.homeAddress ?? ""),
    phone: String(row.phone ?? ""),
    email: String(row.email ?? ""),
    customFields: parseCustomFields(row.customFields),
    user_id: String(row.user_id ?? "owner"),
  };
}

export async function getProfile(
  db: D1Database,
  userId: string
): Promise<InstructorProfileRecord | null> {
  const row = await db
    .prepare("SELECT * FROM instructor_profile WHERE user_id = ? LIMIT 1")
    .bind(userId)
    .first<Record<string, unknown>>();
  return row ? normalizeProfile(row) : null;
}

export async function upsertProfile(
  db: D1Database,
  userId: string,
  input: Record<string, unknown>
): Promise<InstructorProfileRecord> {
  const existing = await getProfile(db, userId);

  const name = Object.prototype.hasOwnProperty.call(input, "name")
    ? String(input.name ?? "")
    : (existing?.name ?? "");
  const homeAddress = Object.prototype.hasOwnProperty.call(input, "homeAddress")
    ? String(input.homeAddress ?? "")
    : (existing?.homeAddress ?? "");
  const phone = Object.prototype.hasOwnProperty.call(input, "phone")
    ? String(input.phone ?? "")
    : (existing?.phone ?? "");
  const email = Object.prototype.hasOwnProperty.call(input, "email")
    ? String(input.email ?? "")
    : (existing?.email ?? "");
  const customFieldsValue = Object.prototype.hasOwnProperty.call(input, "customFields")
    ? input.customFields
    : (existing?.customFields ?? []);
  const customFieldsJson =
    typeof customFieldsValue === "string"
      ? customFieldsValue
      : JSON.stringify(customFieldsValue ?? []);

  const homeAddressChanged =
    Object.prototype.hasOwnProperty.call(input, "homeAddress") &&
    homeAddress.trim() !== (existing?.homeAddress ?? "").trim();

  if (existing) {
    await db
      .prepare(
        `UPDATE instructor_profile
         SET name = ?, homeAddress = ?, phone = ?, email = ?, customFields = ?
         WHERE id = ? AND user_id = ?`
      )
      .bind(name, homeAddress, phone, email, customFieldsJson, existing.id, userId)
      .run();
  } else {
    const id = typeof input.id === "string" && input.id.trim() ? input.id.trim() : generateId("profile");
    await db
      .prepare(
        `INSERT INTO instructor_profile (id, name, homeAddress, phone, email, customFields, user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(id, name, homeAddress, phone, email, customFieldsJson, userId)
      .run();
  }

  if (homeAddressChanged) {
    await db
      .prepare(
        `UPDATE lectures
         SET travelUpdatedAt = NULL
         WHERE user_id = ? AND travelDistanceKm IS NOT NULL`
      )
      .bind(userId)
      .run();
  }

  const saved = await getProfile(db, userId);
  if (!saved) {
    throw new Error("Failed to load saved instructor profile");
  }
  return saved;
}
