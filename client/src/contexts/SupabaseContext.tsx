import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { App as CapApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { ApiError, apiClient } from "../lib/apiClient";
import { useAuth } from "./AuthContext";
import type {
  Lecture,
  LectureContactLog,
  LectureFormData,
  MessageDraft,
  MessageDraftVersion,
  Todo,
  TodoPriority,
  WorkTask,
  WorkTaskStage,
  WorkTaskCategory,
  SmsHistory,
  SmsType,
} from "../types/lecture";
import type { InstructorProfile } from "../types/instructor";
import { toast } from "sonner";
import { getRouteInfo } from "../services/naverRouteService";
import { normalizeWorkflowStage } from "../utils/lectureStatus";

interface SupabaseContextType {
  lectures: Lecture[];
  todos: Todo[];
  workTasks: WorkTask[];
  smsHistory: SmsHistory[];
  contactLogs: LectureContactLog[];
  profile: InstructorProfile | null;
  loading: boolean;
  error: string | null;

  // Lecture Actions
  addLecture: (formData: LectureFormData) => Promise<Lecture>;
  addRecurringLectures: (items: LectureFormData[]) => Promise<Lecture[]>;
  bulkAddLectures: (items: LectureFormData[], policy: "skip" | "overwrite" | "add") => Promise<number>;
  updateLecture: (id: string, data: Partial<Lecture>) => Promise<void>;
  calculateLectureRoute: (id: string) => Promise<void>;
  deleteLecture: (id: string) => Promise<void>;
  bulkDeleteLectures: (ids: string[]) => Promise<void>;
  bulkUpdateLectures: (ids: string[], data: Partial<Lecture>) => Promise<void>;

  // Trash Actions (soft delete, 30-day retention)
  deletedLectures: Lecture[];
  trashLoading: boolean;
  refreshDeletedLectures: () => Promise<void>;
  restoreLecture: (id: string) => Promise<void>;
  permanentlyDeleteLecture: (id: string) => Promise<void>;
  emptyTrash: () => Promise<void>;

  // Todo Actions
  addTodo: (data: { text: string; priority: TodoPriority; dueDate?: string; lectureId?: string }) => Promise<void>;
  toggleTodo: (id: string) => Promise<void>;
  deleteTodo: (id: string) => Promise<void>;
  updateTodo: (id: string, data: Partial<Todo>) => Promise<void>;
  bulkDeleteTodos: (ids: string[]) => Promise<void>;
  bulkUpdateTodos: (ids: string[], data: Partial<Todo>) => Promise<void>;

  // WorkTask Actions
  initTasks: (lectureId: string) => Promise<void>;
  addWorkTask: (lectureId: string, stage: WorkTaskStage, text: string, category?: WorkTaskCategory) => Promise<void>;
  toggleWorkTask: (taskId: string) => Promise<void>;
  deleteWorkTask: (taskId: string) => Promise<void>;
  toggleStarWorkTask: (taskId: string) => Promise<void>;

  // SMS Actions
  recordSms: (lectureId: string, type: SmsType, recipient: string, content: string) => Promise<SmsHistory | undefined>;
  deleteSmsRecord: (smsId: string) => Promise<void>;

  // Message Draft Actions
  getMessageDraft: (lectureId: string, messageType: SmsType) => Promise<MessageDraft | null>;
  upsertMessageDraft: (
    lectureId: string,
    messageType: SmsType,
    content: string,
    expectedVersion: MessageDraftVersion | null
  ) => Promise<MessageDraft>;
  clearMessageDraft: (
    lectureId: string,
    messageType: SmsType,
    expectedVersion: MessageDraftVersion | null
  ) => Promise<MessageDraft>;

  // Contact Log Actions
  addContactLog: (data: Omit<LectureContactLog, "id" | "createdAt" | "updatedAt">) => Promise<LectureContactLog>;
  updateContactLog: (
    id: string,
    data: Partial<Omit<LectureContactLog, "id" | "lectureId" | "createdAt">>
  ) => Promise<void>;
  deleteContactLog: (id: string) => Promise<void>;

  // Profile Actions
  updateProfile: (data: Partial<InstructorProfile>) => Promise<void>;
}

const SupabaseContext = createContext<SupabaseContextType | undefined>(undefined);

export class MessageDraftConflictError extends Error {
  constructor() {
    super("문자 초안이 다른 곳에서 변경되었습니다.");
    this.name = "MessageDraftConflictError";
  }
}

export const TRASH_RETENTION_DAYS = 30;

export function trashDaysRemaining(deletedAt?: string | null): number {
  if (!deletedAt) return TRASH_RETENTION_DAYS;
  const elapsedMs = Date.now() - new Date(deletedAt).getTime();
  if (Number.isNaN(elapsedMs)) return TRASH_RETENTION_DAYS;
  const remaining = TRASH_RETENTION_DAYS - Math.floor(elapsedMs / (24 * 60 * 60 * 1000));
  return Math.max(0, remaining);
}

const DEFAULT_PROFILE: InstructorProfile = {
  name: "",
  homeAddress: "",
  phone: "",
  email: "",
  customFields: [
    { id: "bank", label: "주거래 은행 및 계좌번호", value: "" },
    { id: "affiliation", label: "소속 및 직함", value: "" },
    { id: "specialty", label: "주요 강의 분야", value: "" },
  ],
};

const LEGACY_LOCAL_DATA_KEYS = [
  "lecture-archive-lectures",
  "lecture-archive-v2-todos",
  "lecture-archive-worktasks",
  "lecture-archive-smshistory",
  "lecture-archive-instructor-profile",
] as const;

function clearLegacyLocalData(): void {
  for (const key of LEGACY_LOCAL_DATA_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage cleanup errors
    }
  }
}

function normalizeLecture(row: any): Lecture {
  return {
    id: row.id,
    organization: row.organization ?? "",
    title: row.title ?? "",
    topic: row.topic ?? "",
    target: row.target ?? "",
    date: row.date ?? "",
    duration: row.duration ?? "",
    startTime: row.startTime ?? "",
    endTime: row.endTime ?? "",
    participants: row.participants ?? 0,
    location: row.location ?? "",
    locationName: row.locationName ?? "",
    roadAddress: row.roadAddress ?? "",
    jibunAddress: row.jibunAddress ?? "",
    locationX: row.locationX ?? "",
    locationY: row.locationY ?? "",
    placeMemo: row.placeMemo ?? "",
    preparationItems: row.preparationItems ?? "",
    requestMemo: row.requestMemo ?? "",
    content: row.content ?? "",
    reflection: row.reflection ?? "",
    managerName: row.managerName ?? "",
    managerPhone: row.managerPhone ?? "",
    fee: row.fee ?? 0,
    paymentStatus: row.paymentStatus ?? "unpaid",
    paidAmount: row.paidAmount ?? 0,
    workflowStage: normalizeWorkflowStage(row.workflowStage),
    actualParticipants: row.actualParticipants ?? null,
    paymentDate: row.paymentDate ?? "",
    reportSubmitted: Boolean(row.reportSubmitted),
    reportSubmittedAt: row.reportSubmittedAt ?? "",
    satisfactionMemo: row.satisfactionMemo ?? "",
    improvementMemo: row.improvementMemo ?? "",
    blogWritten: Boolean(row.blogWritten),
    blogUrl: row.blogUrl ?? "",
    afterMemo: row.afterMemo ?? "",
    participantReaction: row.participantReaction ?? "",
    instructorMemo: row.instructorMemo ?? "",
    memorableQuestion: row.memorableQuestion ?? "",
    createdAt: row.createdAt ?? new Date().toISOString(),
    updatedAt: row.updatedAt ?? null,
    travelDistanceKm: typeof row.travelDistanceKm === "number" ? row.travelDistanceKm : null,
    travelDurationMin: typeof row.travelDurationMin === "number" ? row.travelDurationMin : null,
    travelUpdatedAt: row.travelUpdatedAt ?? null,
    deleted_at: row.deleted_at ?? null,
    user_id: row.user_id ?? "owner",
  };
}

function normalizeContactLog(row: any): LectureContactLog {
  return {
    id: row.id,
    lectureId: row.lectureId ?? "",
    channel: row.channel ?? "other",
    topic: row.topic ?? "general",
    title: row.title ?? "",
    content: row.content ?? "",
    contactName: row.contactName ?? "",
    contactValue: row.contactValue ?? "",
    important: Boolean(row.important),
    occurredAt: row.occurredAt ?? new Date().toISOString(),
    createdAt: row.createdAt ?? new Date().toISOString(),
    updatedAt: row.updatedAt ?? null,
    user_id: row.user_id ?? "owner",
  };
}

function requireOwnerId(ownerId: string | null): string {
  if (!ownerId) {
    throw new Error("로그인한 사용자만 데이터에 접근할 수 있습니다.");
  }
  return ownerId;
}

interface BootstrapResponse {
  lectures: Lecture[];
  todos: Todo[];
  workTasks: WorkTask[];
  smsHistory: SmsHistory[];
  contactLogs: LectureContactLog[];
  profile: InstructorProfile | null;
}

export function SupabaseProvider({ children }: { children: React.ReactNode }) {
  const [lectures, setLectures] = useState<Lecture[]>([]);
  const [todos, setTodos] = useState<Todo[]>([]);
  const [workTasks, setWorkTasks] = useState<WorkTask[]>([]);
  const [smsHistory, setSmsHistory] = useState<SmsHistory[]>([]);
  const [contactLogs, setContactLogs] = useState<LectureContactLog[]>([]);
  const [profile, setProfile] = useState<InstructorProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletedLectures, setDeletedLectures] = useState<Lecture[]>([]);
  const [trashLoading, setTrashLoading] = useState(false);
  const initializingRef = useRef<Record<string, boolean>>({});
  const lectureDeletionPromisesRef = useRef<Map<string, Promise<void>>>(new Map());
  const bootstrapInFlightRef = useRef(false);
  const lastBootstrapAtRef = useRef(0);
  const { user } = useAuth();
  const ownerId = user?.id ?? null;

  useEffect(() => {
    let mounted = true;
    const RESYNC_MIN_INTERVAL_MS = 3000;

    async function loadBootstrap(options: { silent: boolean }) {
      if (!ownerId) {
        setLectures([]);
        setTodos([]);
        setWorkTasks([]);
        setSmsHistory([]);
        setContactLogs([]);
        setProfile(null);
        setDeletedLectures([]);
        setError("로그인한 사용자만 데이터에 접근할 수 있습니다.");
        setLoading(false);
        return;
      }

      if (options.silent) {
        if (bootstrapInFlightRef.current) return;
        if (Date.now() - lastBootstrapAtRef.current < RESYNC_MIN_INTERVAL_MS) return;
      }

      bootstrapInFlightRef.current = true;
      try {
        if (!options.silent) {
          setLoading(true);
          setError(null);
          clearLegacyLocalData();
        }

        const data = await apiClient.get<BootstrapResponse>("/api/bootstrap");
        if (!mounted) return;

        lastBootstrapAtRef.current = Date.now();
        setLectures((data.lectures || []).map(normalizeLecture));
        setTodos(data.todos || []);
        setWorkTasks(data.workTasks || []);
        setSmsHistory(data.smsHistory || []);
        setContactLogs((data.contactLogs || []).map(normalizeContactLog));
        setProfile(data.profile ?? null);
      } catch (err) {
        if (!mounted) return;
        if (options.silent) {
          console.warn("Workers API 백그라운드 재동기화 오류:", err);
        } else {
          console.error("Workers API 초기 로드 오류:", err);
          setError("데이터를 불러오지 못했습니다. 다시 시도해주세요.");
          toast.error("데이터를 불러오지 못했습니다. 다시 시도해주세요.");
        }
      } finally {
        bootstrapInFlightRef.current = false;
        if (mounted && !options.silent) setLoading(false);
      }
    }

    void loadBootstrap({ silent: false });

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "hidden") return;
      void loadBootstrap({ silent: true });
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    let appStateListenerPromise: Promise<{ remove: () => Promise<void> }> | null = null;
    if (Capacitor.isNativePlatform()) {
      appStateListenerPromise = CapApp.addListener("appStateChange", ({ isActive }) => {
        if (isActive) {
          void loadBootstrap({ silent: true });
        }
      });
    }

    return () => {
      mounted = false;
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      if (appStateListenerPromise) {
        void appStateListenerPromise.then((handle) => handle.remove());
      }
    };
  }, [ownerId]);

  // Sync SMS added from other utilities via custom event
  useEffect(() => {
    const handleSmsAdded = (e: Event) => {
      if (!ownerId) return;
      const record = (e as CustomEvent<SmsHistory>).detail;
      if (!record?.id) return;
      setSmsHistory((prev) => {
        if (prev.some((item) => item.id === record.id)) return prev;
        return [record, ...prev];
      });
    };
    window.addEventListener("supabase-sms-added", handleSmsAdded);
    return () => window.removeEventListener("supabase-sms-added", handleSmsAdded);
  }, [ownerId]);

  // ==================== LECTURE CRUD ====================

  const addLecture = useCallback(async (formData: LectureFormData): Promise<Lecture> => {
    requireOwnerId(ownerId);
    try {
      const { lecture } = await apiClient.post<{ lecture: Lecture }>("/api/lectures", {
        ...formData,
        workflowStage: formData.workflowStage ?? "before",
      });
      const normalized = normalizeLecture(lecture);
      setLectures((prev) => [normalized, ...prev]);
      toast.success(`"${normalized.title}" 일정이 정상적으로 등록되었습니다.`);
      return normalized;
    } catch (err) {
      console.error("[API] insert lecture failed", err);
      toast.error("강의를 등록하지 못했습니다. 다시 시도해주세요.");
      throw err;
    }
  }, [ownerId]);

  const addRecurringLectures = useCallback(async (items: LectureFormData[]): Promise<Lecture[]> => {
    if (items.length === 0) return [];
    requireOwnerId(ownerId);
    try {
      const { lectures: created } = await apiClient.post<{ lectures: Lecture[]; affectedCount: number }>(
        "/api/lectures/batch",
        { items, policy: "add" }
      );
      const normalized = (created || []).map(normalizeLecture);
      setLectures((prev) => [...normalized, ...prev]);
      toast.success(`${normalized.length}개의 반복 강의가 정상적으로 등록되었습니다.`);
      return normalized;
    } catch (err) {
      console.error("[API] insert recurring lectures failed", err);
      toast.error("반복 강의를 등록하지 못했습니다. 다시 시도해주세요.");
      throw err;
    }
  }, [ownerId]);

  const bulkAddLectures = useCallback(
    async (items: LectureFormData[], policy: "skip" | "overwrite" | "add"): Promise<number> => {
      requireOwnerId(ownerId);
      if (items.length === 0) return 0;
      try {
        const { lectures: affected, affectedCount } = await apiClient.post<{
          lectures: Lecture[];
          affectedCount: number;
        }>("/api/lectures/batch", { items, policy });
        const normalized = (affected || []).map(normalizeLecture);
        const byId = new Map(normalized.map((lec) => [lec.id, lec]));

        setLectures((prev) => {
          const updated = prev.map((lec) => byId.get(lec.id) ?? lec);
          const existingIds = new Set(prev.map((lec) => lec.id));
          const newlyAdded = normalized.filter((lec) => !existingIds.has(lec.id));
          return [...newlyAdded, ...updated];
        });
        return affectedCount;
      } catch (err) {
        console.error("[API] bulk add lectures failed", err);
        toast.error("강의를 일괄 등록하지 못했습니다. 다시 시도해주세요.");
        throw err;
      }
    },
    [ownerId]
  );

  const updateLecture = useCallback(async (id: string, data: Partial<Lecture>): Promise<void> => {
    requireOwnerId(ownerId);
    try {
      const { lecture } = await apiClient.patch<{ lecture: Lecture }>(`/api/lectures/${encodeURIComponent(id)}`, data);
      const normalized = normalizeLecture(lecture);
      setLectures((prev) => prev.map((item) => (item.id === id ? normalized : item)));
    } catch (err) {
      console.error("[API] update lecture failed", err);
      throw err;
    }
  }, [ownerId]);

  const calculateLectureRoute = useCallback(async (id: string): Promise<void> => {
    requireOwnerId(ownerId);
    const target = lectures.find((lecture) => lecture.id === id);
    if (!target) throw new Error("강의를 찾을 수 없습니다.");
    if (!profile?.homeAddress?.trim()) throw new Error("강사 집 주소가 설정되지 않았습니다.");
    if (!target.location?.trim()) throw new Error("강의 장소가 설정되지 않았습니다.");

    const goalCoords = target.locationX && target.locationY ? { x: target.locationX, y: target.locationY } : undefined;
    const route = await getRouteInfo(profile.homeAddress, target.location, goalCoords);
    const routeData: Partial<Lecture> = {
      travelDistanceKm: route.distanceKm,
      travelDurationMin: route.durationMin,
      travelUpdatedAt: new Date().toISOString(),
    };

    const { lecture } = await apiClient.patch<{ lecture: Lecture }>(
      `/api/lectures/${encodeURIComponent(id)}`,
      routeData
    );
    const normalized = normalizeLecture(lecture);
    setLectures((prev) => prev.map((item) => (item.id === id ? normalized : item)));
  }, [lectures, ownerId, profile]);

  const deleteLecture = useCallback((id: string): Promise<void> => {
    const existingPromise = lectureDeletionPromisesRef.current.get(id);
    if (existingPromise) return existingPromise;

    const deletionPromise = (async () => {
      try {
        requireOwnerId(ownerId);
        await apiClient.delete(`/api/lectures/${encodeURIComponent(id)}`);
        setLectures((prev) => prev.filter((lecture) => lecture.id !== id));
        setTodos((prev) => prev.filter((todo) => todo.lectureId !== id));
        setWorkTasks((prev) => prev.filter((task) => task.lectureId !== id));
        setSmsHistory((prev) => prev.filter((sms) => sms.lectureId !== id));
        setContactLogs((prev) => prev.filter((log) => log.lectureId !== id));
        toast.success("강의를 휴지통으로 옮겼습니다.");
      } catch (err) {
        console.error("[API] soft delete lecture failed", err);
        toast.error("강의를 삭제하지 못했습니다. 다시 시도해주세요.");
        throw err;
      }
    })().finally(() => {
      lectureDeletionPromisesRef.current.delete(id);
    });

    lectureDeletionPromisesRef.current.set(id, deletionPromise);
    return deletionPromise;
  }, [ownerId]);

  const bulkDeleteLectures = useCallback(async (ids: string[]): Promise<void> => {
    requireOwnerId(ownerId);
    try {
      await Promise.all(ids.map((id) => apiClient.delete(`/api/lectures/${encodeURIComponent(id)}`)));
      const deletedIds = new Set(ids);
      setLectures((prev) => prev.filter((lecture) => !deletedIds.has(lecture.id)));
      setTodos((prev) => prev.filter((todo) => !todo.lectureId || !deletedIds.has(todo.lectureId)));
      setWorkTasks((prev) => prev.filter((task) => !deletedIds.has(task.lectureId)));
      setSmsHistory((prev) => prev.filter((sms) => !deletedIds.has(sms.lectureId)));
      setContactLogs((prev) => prev.filter((log) => !deletedIds.has(log.lectureId)));
      toast.success("선택한 강의를 휴지통으로 옮겼습니다.");
    } catch (err) {
      console.error("[API] bulk soft delete lectures failed", err);
      toast.error("선택한 강의를 삭제하지 못했습니다. 다시 시도해주세요.");
      throw err;
    }
  }, [ownerId]);

  const bulkUpdateLectures = useCallback(async (ids: string[], data: Partial<Lecture>): Promise<void> => {
    requireOwnerId(ownerId);
    try {
      const updated = await Promise.all(
        ids.map((id) =>
          apiClient
            .patch<{ lecture: Lecture }>(`/api/lectures/${encodeURIComponent(id)}`, data)
            .then((res) => normalizeLecture(res.lecture))
        )
      );
      const updatedMap = new Map(updated.map((lec) => [lec.id, lec]));
      setLectures((prev) => prev.map((lecture) => updatedMap.get(lecture.id) ?? lecture));
      toast.success("선택한 강의 일정이 일괄 변경되었습니다.");
    } catch (err) {
      console.error("[API] bulk update lectures failed", err);
      toast.error("강의를 일괄 수정하지 못했습니다. 다시 시도해주세요.");
      throw err;
    }
  }, [ownerId]);

  // ==================== TRASH ACTIONS ====================

  const refreshDeletedLectures = useCallback(async (): Promise<void> => {
    requireOwnerId(ownerId);
    setTrashLoading(true);
    try {
      const { lectures: trashed } = await apiClient.get<{ lectures: Lecture[] }>("/api/lectures?deleted=true");
      setDeletedLectures((trashed || []).map(normalizeLecture));
    } finally {
      setTrashLoading(false);
    }
  }, [ownerId]);

  const restoreLecture = useCallback(async (id: string): Promise<void> => {
    requireOwnerId(ownerId);
    try {
      const { lecture } = await apiClient.post<{ lecture: Lecture }>(
        `/api/lectures/${encodeURIComponent(id)}/restore`
      );
      const restored = normalizeLecture(lecture);
      const query = `?lectureId=${encodeURIComponent(id)}`;

      const [todosRes, tasksRes, smsRes, logsRes] = await Promise.allSettled([
        apiClient.get<{ todos: Todo[] }>(`/api/todos${query}`),
        apiClient.get<{ workTasks: WorkTask[] }>(`/api/work-tasks${query}`),
        apiClient.get<{ smsHistory: SmsHistory[] }>(`/api/sms-history${query}`),
        apiClient.get<{ contactLogs: LectureContactLog[] }>(`/api/contact-logs${query}`),
      ]);

      setLectures((prev) =>
        [restored, ...prev.filter((item) => item.id !== id)].sort((a, b) =>
          (b.createdAt ?? "").localeCompare(a.createdAt ?? "")
        )
      );
      setDeletedLectures((prev) => prev.filter((item) => item.id !== id));

      if (todosRes.status === "fulfilled") {
        setTodos((prev) => [...prev.filter((t) => t.lectureId !== id), ...(todosRes.value.todos || [])]);
      }
      if (tasksRes.status === "fulfilled") {
        setWorkTasks((prev) => [...prev.filter((t) => t.lectureId !== id), ...(tasksRes.value.workTasks || [])]);
      }
      if (smsRes.status === "fulfilled") {
        setSmsHistory((prev) => [...prev.filter((s) => s.lectureId !== id), ...(smsRes.value.smsHistory || [])]);
      }
      if (logsRes.status === "fulfilled") {
        setContactLogs((prev) => [
          ...prev.filter((l) => l.lectureId !== id),
          ...(logsRes.value.contactLogs || []).map(normalizeContactLog),
        ]);
      }

      const anyFailed = [todosRes, tasksRes, smsRes, logsRes].some((r) => r.status === "rejected");
      if (anyFailed) {
        toast.warning("강의는 복원했지만 일부 연결 데이터를 불러오지 못했습니다. 새로고침해 주세요.");
      } else {
        toast.success("강의를 복원했습니다.");
      }
    } catch (err) {
      console.error("[API] restore lecture failed", err);
      toast.error("강의를 복원하지 못했습니다. 다시 시도해주세요.");
      throw err;
    }
  }, [ownerId]);

  const permanentlyDeleteLecture = useCallback(async (id: string): Promise<void> => {
    requireOwnerId(ownerId);
    try {
      await apiClient.delete(`/api/lectures/${encodeURIComponent(id)}/permanent`);
      setDeletedLectures((prev) => prev.filter((lecture) => lecture.id !== id));
      toast.success("강의를 완전히 삭제했습니다.");
    } catch (err) {
      console.error("[API] permanently delete lecture failed", err);
      toast.error("강의를 완전히 삭제하지 못했습니다. 다시 시도해주세요.");
      throw err;
    }
  }, [ownerId]);

  const emptyTrash = useCallback(async (): Promise<void> => {
    requireOwnerId(ownerId);
    try {
      const { deletedCount } = await apiClient.delete<{ ok: boolean; deletedCount: number }>(
        "/api/lectures/trash/empty"
      );
      setDeletedLectures([]);
      if (!deletedCount) {
        toast.info("휴지통이 이미 비어 있습니다.");
        return;
      }
      toast.success(`휴지통을 비웠습니다. 강의 ${deletedCount}건을 완전히 삭제했습니다.`);
    } catch (err) {
      console.error("[API] empty trash failed", err);
      toast.error("휴지통을 비우지 못했습니다. 다시 시도해주세요.");
      throw err;
    }
  }, [ownerId]);

  // ==================== TODO CRUD ====================

  const addTodo = useCallback(
    async (data: { text: string; priority: TodoPriority; dueDate?: string; lectureId?: string }): Promise<void> => {
      requireOwnerId(ownerId);
      try {
        const { todo } = await apiClient.post<{ todo: Todo }>("/api/todos", data);
        setTodos((prev) => [todo, ...prev]);
        toast.success("새로운 할 일이 추가되었습니다.");
      } catch (err) {
        toast.error("할 일을 추가하지 못했습니다. 다시 시도해주세요.");
        throw err;
      }
    },
    [ownerId]
  );

  const toggleTodo = useCallback(async (id: string): Promise<void> => {
    requireOwnerId(ownerId);
    const target = todos.find((t) => t.id === id);
    if (!target) return;
    try {
      const { todo } = await apiClient.patch<{ todo: Todo }>(`/api/todos/${encodeURIComponent(id)}`, {
        done: !target.done,
      });
      setTodos((prev) => prev.map((t) => (t.id === id ? todo : t)));
    } catch (err) {
      toast.error("할 일 상태를 변경하지 못했습니다. 다시 시도해주세요.");
      throw err;
    }
  }, [ownerId, todos]);

  const deleteTodo = useCallback(async (id: string): Promise<void> => {
    requireOwnerId(ownerId);
    try {
      await apiClient.delete(`/api/todos/${encodeURIComponent(id)}`);
      setTodos((prev) => prev.filter((t) => t.id !== id));
      toast.success("할 일이 삭제되었습니다.");
    } catch (err) {
      toast.error("할 일을 삭제하지 못했습니다. 다시 시도해주세요.");
      throw err;
    }
  }, [ownerId]);

  const updateTodo = useCallback(async (id: string, data: Partial<Todo>): Promise<void> => {
    requireOwnerId(ownerId);
    try {
      const { todo } = await apiClient.patch<{ todo: Todo }>(`/api/todos/${encodeURIComponent(id)}`, data);
      setTodos((prev) => prev.map((t) => (t.id === id ? todo : t)));
    } catch (err) {
      toast.error("할 일을 수정하지 못했습니다. 다시 시도해주세요.");
      throw err;
    }
  }, [ownerId]);

  const bulkDeleteTodos = useCallback(async (ids: string[]): Promise<void> => {
    requireOwnerId(ownerId);
    try {
      await Promise.all(ids.map((id) => apiClient.delete(`/api/todos/${encodeURIComponent(id)}`)));
      const deletedSet = new Set(ids);
      setTodos((prev) => prev.filter((t) => !deletedSet.has(t.id)));
      toast.success("선택한 할 일이 삭제되었습니다.");
    } catch (err) {
      toast.error("선택한 할 일을 삭제하지 못했습니다. 다시 시도해주세요.");
      throw err;
    }
  }, [ownerId]);

  const bulkUpdateTodos = useCallback(async (ids: string[], data: Partial<Todo>): Promise<void> => {
    requireOwnerId(ownerId);
    try {
      const updated = await Promise.all(
        ids.map((id) =>
          apiClient.patch<{ todo: Todo }>(`/api/todos/${encodeURIComponent(id)}`, data).then((r) => r.todo)
        )
      );
      const updatedMap = new Map(updated.map((t) => [t.id, t]));
      setTodos((prev) => prev.map((t) => updatedMap.get(t.id) ?? t));
      toast.success("선택한 할 일이 일괄 수정되었습니다.");
    } catch (err) {
      toast.error("선택한 할 일을 수정하지 못했습니다. 다시 시도해주세요.");
      throw err;
    }
  }, [ownerId]);

  // ==================== WORKTASK CRUD ====================

  const initTasks = useCallback(async (lectureId: string): Promise<void> => {
    requireOwnerId(ownerId);
    if (!lectureId) return;
    if (workTasks.some((task) => task.lectureId === lectureId)) return;
    if (initializingRef.current[lectureId]) return;
    initializingRef.current[lectureId] = true;

    try {
      const { workTasks: existing } = await apiClient.get<{ workTasks: WorkTask[] }>(
        `/api/work-tasks?lectureId=${encodeURIComponent(lectureId)}`
      );
      if (existing && existing.length > 0) {
        setWorkTasks((prev) => {
          const filtered = prev.filter((task) => task.lectureId !== lectureId);
          return [...filtered, ...existing];
        });
      }
    } catch (err) {
      initializingRef.current[lectureId] = false;
      throw err;
    }
  }, [ownerId, workTasks]);

  const addWorkTask = useCallback(
    async (
      lectureId: string,
      stage: WorkTaskStage,
      text: string,
      category: WorkTaskCategory = "other"
    ): Promise<void> => {
      requireOwnerId(ownerId);
      if (!lectureId) return;
      try {
        const { workTask } = await apiClient.post<{ workTask: WorkTask }>("/api/work-tasks", {
          lectureId,
          stage,
          category,
          text,
        });
        setWorkTasks((prev) => (prev.some((t) => t.id === workTask.id) ? prev : [...prev, workTask]));
        toast.success("준비사항 항목이 추가되었습니다.");
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          toast.info("이미 동일한 준비사항 항목이 존재합니다.");
          return;
        }
        toast.error("준비사항을 등록하지 못했습니다. 다시 시도해주세요.");
        throw err;
      }
    },
    [ownerId]
  );

  const toggleWorkTask = useCallback(async (taskId: string): Promise<void> => {
    requireOwnerId(ownerId);
    const target = workTasks.find((t) => t.id === taskId);
    if (!target) return;
    try {
      const { workTask } = await apiClient.patch<{ workTask: WorkTask }>(
        `/api/work-tasks/${encodeURIComponent(taskId)}`,
        { done: !target.done }
      );
      setWorkTasks((prev) => prev.map((task) => (task.id === taskId ? workTask : task)));
    } catch (err) {
      toast.error("준비사항 상태를 변경하지 못했습니다. 다시 시도해주세요.");
      throw err;
    }
  }, [ownerId, workTasks]);

  const deleteWorkTask = useCallback(async (taskId: string): Promise<void> => {
    requireOwnerId(ownerId);
    try {
      await apiClient.delete(`/api/work-tasks/${encodeURIComponent(taskId)}`);
      setWorkTasks((prev) => prev.filter((task) => task.id !== taskId));
      toast.success("준비사항 항목이 삭제되었습니다.");
    } catch (err) {
      toast.error("준비사항을 삭제하지 못했습니다. 다시 시도해주세요.");
      throw err;
    }
  }, [ownerId]);

  const toggleStarWorkTask = useCallback(async (taskId: string): Promise<void> => {
    requireOwnerId(ownerId);
    const target = workTasks.find((t) => t.id === taskId);
    if (!target) return;
    try {
      const { workTask } = await apiClient.patch<{ workTask: WorkTask }>(
        `/api/work-tasks/${encodeURIComponent(taskId)}`,
        { starred: !target.starred }
      );
      setWorkTasks((prev) => prev.map((task) => (task.id === taskId ? workTask : task)));
    } catch (err) {
      toast.error("준비사항 중요 표시를 변경하지 못했습니다. 다시 시도해주세요.");
      throw err;
    }
  }, [ownerId, workTasks]);

  // ==================== MESSAGE DRAFT CRUD ====================

  const getMessageDraft = useCallback(
    async (lectureId: string, messageType: SmsType): Promise<MessageDraft | null> => {
      requireOwnerId(ownerId);
      const params = new URLSearchParams({ lectureId, messageType });
      const { draft } = await apiClient.get<{ draft: MessageDraft | null }>(
        `/api/message-drafts?${params.toString()}`
      );
      return draft ?? null;
    },
    [ownerId]
  );

  const saveMessageDraft = useCallback(
    async (
      lectureId: string,
      messageType: SmsType,
      content: string,
      isCleared: boolean,
      expectedVersion: MessageDraftVersion | null
    ): Promise<MessageDraft> => {
      requireOwnerId(ownerId);
      try {
        const { draft } = await apiClient.put<{ draft: MessageDraft }>("/api/message-drafts", {
          lectureId,
          messageType,
          content,
          isCleared,
          expectedUpdatedAt: expectedVersion?.updatedAt ?? null,
        });
        return draft;
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          throw new MessageDraftConflictError();
        }
        throw new Error(
          isCleared ? "문자 초안을 초기화하지 못했습니다." : "문자 초안을 저장하지 못했습니다."
        );
      }
    },
    [ownerId]
  );

  const upsertMessageDraft = useCallback(
    async (
      lectureId: string,
      messageType: SmsType,
      content: string,
      expectedVersion: MessageDraftVersion | null
    ): Promise<MessageDraft> => saveMessageDraft(lectureId, messageType, content, false, expectedVersion),
    [saveMessageDraft]
  );

  const clearMessageDraft = useCallback(
    async (
      lectureId: string,
      messageType: SmsType,
      expectedVersion: MessageDraftVersion | null
    ): Promise<MessageDraft> => saveMessageDraft(lectureId, messageType, "", true, expectedVersion),
    [saveMessageDraft]
  );

  // ==================== SMS CRUD ====================

  const recordSms = useCallback(
    async (lectureId: string, type: SmsType, recipient: string, content: string): Promise<SmsHistory | undefined> => {
      requireOwnerId(ownerId);
      if (!lectureId) return undefined;
      try {
        const { smsHistory: saved } = await apiClient.post<{ smsHistory: SmsHistory }>("/api/sms-history", {
          lectureId,
          type,
          recipient,
          content,
        });
        setSmsHistory((prev) => [saved, ...prev]);
        return saved;
      } catch (err) {
        toast.error("문자 발송 이력을 저장하지 못했습니다. 다시 시도해주세요.");
        throw err;
      }
    },
    [ownerId]
  );

  const deleteSmsRecord = useCallback(async (smsId: string): Promise<void> => {
    requireOwnerId(ownerId);
    try {
      await apiClient.delete(`/api/sms-history/${encodeURIComponent(smsId)}`);
      setSmsHistory((prev) => prev.filter((sms) => sms.id !== smsId));
      toast.success("SMS 발송 이력이 삭제되었습니다.");
    } catch (err) {
      toast.error("문자 발송 이력을 삭제하지 못했습니다. 다시 시도해주세요.");
      throw err;
    }
  }, [ownerId]);

  // ==================== CONTACT LOG CRUD ====================

  const sortContactLogs = (items: LectureContactLog[]) =>
    [...items].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

  const addContactLog = useCallback(
    async (data: Omit<LectureContactLog, "id" | "createdAt" | "updatedAt">): Promise<LectureContactLog> => {
      requireOwnerId(ownerId);
      try {
        const { contactLog } = await apiClient.post<{ contactLog: LectureContactLog }>("/api/contact-logs", data);
        const normalized = normalizeContactLog(contactLog);
        setContactLogs((prev) => sortContactLogs([normalized, ...prev]));
        toast.success("소통 기록이 추가되었습니다.");
        return normalized;
      } catch (err) {
        toast.error("소통 기록을 저장하지 못했습니다. 다시 시도해주세요.");
        throw err;
      }
    },
    [ownerId]
  );

  const updateContactLog = useCallback(
    async (
      id: string,
      data: Partial<Omit<LectureContactLog, "id" | "lectureId" | "createdAt">>
    ): Promise<void> => {
      requireOwnerId(ownerId);
      try {
        const { contactLog } = await apiClient.patch<{ contactLog: LectureContactLog }>(
          `/api/contact-logs/${encodeURIComponent(id)}`,
          data
        );
        const normalized = normalizeContactLog(contactLog);
        setContactLogs((prev) => sortContactLogs(prev.map((log) => (log.id === id ? normalized : log))));
        toast.success("소통 기록이 수정되었습니다.");
      } catch (err) {
        toast.error("소통 기록을 수정하지 못했습니다. 다시 시도해주세요.");
        throw err;
      }
    },
    [ownerId]
  );

  const deleteContactLog = useCallback(async (id: string): Promise<void> => {
    requireOwnerId(ownerId);
    try {
      await apiClient.delete(`/api/contact-logs/${encodeURIComponent(id)}`);
      setContactLogs((prev) => prev.filter((log) => log.id !== id));
      toast.success("소통 기록이 삭제되었습니다.");
    } catch (err) {
      toast.error("소통 기록을 삭제하지 못했습니다. 다시 시도해주세요.");
      throw err;
    }
  }, [ownerId]);

  // ==================== PROFILE CRUD ====================

  const updateProfile = useCallback(
    async (data: Partial<InstructorProfile>): Promise<void> => {
      requireOwnerId(ownerId);
      const currentProfile = profile ?? DEFAULT_PROFILE;
      const merged = { ...currentProfile, ...data };
      const homeAddressChanged =
        data.homeAddress !== undefined && data.homeAddress.trim() !== (profile?.homeAddress ?? "").trim();

      const { profile: saved } = await apiClient.put<{ profile: InstructorProfile }>("/api/profile", merged);
      setProfile(saved);

      if (homeAddressChanged) {
        setLectures((prev) =>
          prev.map((lecture) =>
            lecture.travelDistanceKm !== null && lecture.travelDistanceKm !== undefined
              ? { ...lecture, travelUpdatedAt: null }
              : lecture
          )
        );
      }
    },
    [ownerId, profile]
  );

  return (
    <SupabaseContext.Provider
      value={{
        lectures,
        todos,
        workTasks,
        smsHistory,
        contactLogs,
        profile,
        loading,
        error,

        addLecture,
        addRecurringLectures,
        bulkAddLectures,
        updateLecture,
        calculateLectureRoute,
        deleteLecture,
        bulkDeleteLectures,
        deletedLectures,
        trashLoading,
        refreshDeletedLectures,
        restoreLecture,
        permanentlyDeleteLecture,
        emptyTrash,
        bulkUpdateLectures,

        addTodo,
        toggleTodo,
        deleteTodo,
        updateTodo,
        bulkDeleteTodos,
        bulkUpdateTodos,

        initTasks,
        addWorkTask,
        toggleWorkTask,
        deleteWorkTask,
        toggleStarWorkTask,

        recordSms,
        deleteSmsRecord,

        getMessageDraft,
        upsertMessageDraft,
        clearMessageDraft,

        addContactLog,
        updateContactLog,
        deleteContactLog,

        updateProfile,
      }}
    >
      {children}
    </SupabaseContext.Provider>
  );
}

export function useSupabase() {
  const context = useContext(SupabaseContext);
  if (!context) {
    throw new Error("useSupabase must be used within a SupabaseProvider");
  }
  return context;
}
