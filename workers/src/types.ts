export interface Env {
  DB: D1Database;
  ADMIN_PASSWORD: string;
  JWT_SECRET: string;
  AI_API_TOKEN: string;
  CORS_ORIGIN?: string;
  NAVER_MAPS_CLIENT_ID?: string;
  NAVER_MAPS_CLIENT_SECRET?: string;
  KAKAO_REST_API_KEY?: string;
}

export type AuthRole = "admin" | "ai";

export interface AuthUser {
  id: string;
  role: AuthRole;
}

export interface AppVariables {
  user: AuthUser;
}

export type AppBindings = {
  Bindings: Env;
  Variables: AppVariables;
};

export type SmsType = "reminder" | "confirm" | "thankyou" | "custom";

export interface LectureRecord {
  id: string;
  organization: string;
  title: string;
  topic: string;
  target: string;
  date: string;
  duration: string;
  startTime: string;
  endTime: string;
  participants: number;
  actualParticipants: number | null;
  location: string;
  locationName: string;
  roadAddress: string;
  jibunAddress: string;
  locationX: string;
  locationY: string;
  placeMemo: string;
  preparationItems: string;
  requestMemo: string;
  content: string;
  reflection: string;
  managerName: string;
  managerPhone: string;
  fee: number;
  paymentStatus: string;
  paidAmount: number;
  paymentDate: string;
  workflowStage: string;
  reportSubmitted: boolean;
  reportSubmittedAt: string;
  satisfactionMemo: string;
  improvementMemo: string;
  blogWritten: boolean;
  blogUrl: string;
  afterMemo: string;
  participantReaction: string;
  instructorMemo: string;
  memorableQuestion: string;
  travelDistanceKm: number | null;
  travelDurationMin: number | null;
  travelUpdatedAt: string | null;
  createdAt: string;
  updatedAt: string | null;
  deleted_at: string | null;
  user_id: string;
}

export interface TodoRecord {
  id: string;
  lectureId: string | null;
  text: string;
  done: boolean;
  priority: string;
  dueDate: string | null;
  createdAt: string;
  user_id: string;
}

export interface WorkTaskRecord {
  id: string;
  lectureId: string | null;
  stage: string;
  category: string;
  text: string;
  done: boolean;
  doneAt: string | null;
  createdAt: string;
  starred: boolean;
  user_id: string;
}

export interface SmsHistoryRecord {
  id: string;
  lectureId: string | null;
  type: string;
  recipient: string;
  content: string;
  sentAt: string;
  user_id: string;
}

export interface ContactLogRecord {
  id: string;
  lectureId: string | null;
  channel: string;
  topic: string;
  title: string;
  content: string;
  contactName: string;
  contactValue: string;
  important: boolean;
  occurredAt: string;
  createdAt: string;
  updatedAt: string | null;
  user_id: string;
}

export interface InstructorProfileRecord {
  id: string;
  name: string;
  homeAddress: string;
  phone: string;
  email: string;
  customFields: unknown;
  user_id: string;
}

export interface MessageDraftRecord {
  id: string;
  lectureId: string;
  userId: string;
  messageType: SmsType;
  content: string;
  isCleared: boolean;
  createdAt: string;
  updatedAt: string;
}
