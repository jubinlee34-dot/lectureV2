import { HttpError } from "../lib/errors";
import {
  createContactLog,
  listContactLogs,
  listSmsHistory,
  listTodos,
  listWorkTasks,
  updateTodo,
} from "../services/childrenService";
import { listMessageDraftsForLecture, saveMessageDraft } from "../services/draftsService";
import {
  createLecture,
  getLectureById,
  listActiveLectures,
  updateLecture,
} from "../services/lecturesService";
import { runMaintenance } from "../services/maintenanceService";
import { getProfile } from "../services/profileService";
import type { McpToolCallResult, McpToolDefinition } from "./protocol";
import { toolError, toolSuccess } from "./protocol";

export const MCP_TOOLS: McpToolDefinition[] = [
  // ==================== READ TOOLS (4) ====================
  {
    name: "list_lectures",
    description:
      "활성 강의 목록을 조회합니다 (휴지통/삭제 강의 제외). 기간(fromDate, toDate), 진행 상태(workflowStage), 기관명(organization)으로 필터링할 수 있습니다.",
    inputSchema: {
      type: "object",
      properties: {
        fromDate: { type: "string", description: "시작 일자 (YYYY-MM-DD, 포함)" },
        toDate: { type: "string", description: "종료 일자 (YYYY-MM-DD, 포함)" },
        workflowStage: {
          type: "string",
          enum: ["before", "after", "promoted"],
          description: "강의 진행 단계 필터",
        },
        organization: { type: "string", description: "기관명 부분 일치 검색어" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_lecture_detail",
    description:
      "특정 강의의 상세 정보와 연결된 할일(todos), 준비사항(work_tasks), 소통 기록(lecture_contact_logs), 문자 이력(sms_history), 문자 초안(message_drafts)을 통합 조회합니다.",
    inputSchema: {
      type: "object",
      properties: {
        lectureId: { type: "string", description: "조회할 강의 ID" },
      },
      required: ["lectureId"],
      additionalProperties: false,
    },
  },
  {
    name: "list_todos",
    description:
      "할일 목록을 조회합니다. 특정 강의 ID(lectureId) 또는 완료 여부(done)로 필터링할 수 있습니다.",
    inputSchema: {
      type: "object",
      properties: {
        lectureId: { type: "string", description: "특정 강의에 연결된 할일만 조회" },
        done: { type: "boolean", description: "완료 여부 필터 (true: 완료, false: 미완료)" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_instructor_profile",
    description: "강사 프로필 정보(이름, 출발 주소, 연락처, 이메일, customFields)를 조회합니다.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },

  // ==================== WRITE TOOLS (5) ====================
  {
    name: "create_lecture",
    description: "새 강의를 등록합니다. 기관명(organization), 강의명(title), 일자(date)는 필수입니다.",
    inputSchema: {
      type: "object",
      properties: {
        organization: { type: "string", description: "기관명 (필수)" },
        title: { type: "string", description: "강의명 (필수)" },
        date: { type: "string", description: "교육 일자 YYYY-MM-DD (필수)" },
        topic: { type: "string", description: "교육 주제" },
        target: { type: "string", description: "교육 대상" },
        duration: { type: "string", description: "교육 시간 (예: 2시간)" },
        startTime: { type: "string", description: "시작 시각 (예: 14:00)" },
        endTime: { type: "string", description: "종료 시각 (예: 16:00)" },
        participants: { type: "number", description: "예정 참여 인원" },
        location: { type: "string", description: "교육 장소 주소" },
        locationName: { type: "string", description: "장소명" },
        roadAddress: { type: "string", description: "도로명 주소" },
        jibunAddress: { type: "string", description: "지번 주소" },
        placeMemo: { type: "string", description: "장소 메모" },
        preparationItems: { type: "string", description: "준비물" },
        requestMemo: { type: "string", description: "기관 요청 사항" },
        content: { type: "string", description: "교육 내용" },
        managerName: { type: "string", description: "담당자 이름" },
        managerPhone: { type: "string", description: "담당자 연락처" },
        fee: { type: "number", description: "강사료" },
        paymentStatus: { type: "string", enum: ["unpaid", "partial", "paid"] },
        paidAmount: { type: "number", description: "입금 금액" },
        paymentDate: { type: "string", description: "입금 일자" },
        workflowStage: { type: "string", enum: ["before", "after", "promoted"] },
      },
      required: ["organization", "title", "date"],
      additionalProperties: false,
    },
  },
  {
    name: "update_lecture",
    description: "기존 강의 정보를 수정합니다. 삭제된 강의는 수정할 수 없습니다.",
    inputSchema: {
      type: "object",
      properties: {
        lectureId: { type: "string", description: "수정할 강의 ID (필수)" },
        organization: { type: "string" },
        title: { type: "string" },
        topic: { type: "string" },
        target: { type: "string" },
        date: { type: "string" },
        duration: { type: "string" },
        startTime: { type: "string" },
        endTime: { type: "string" },
        participants: { type: "number" },
        actualParticipants: { type: ["number", "null"] },
        location: { type: "string" },
        locationName: { type: "string" },
        roadAddress: { type: "string" },
        jibunAddress: { type: "string" },
        placeMemo: { type: "string" },
        preparationItems: { type: "string" },
        requestMemo: { type: "string" },
        content: { type: "string" },
        reflection: { type: "string" },
        managerName: { type: "string" },
        managerPhone: { type: "string" },
        fee: { type: "number" },
        paymentStatus: { type: "string", enum: ["unpaid", "partial", "paid"] },
        paidAmount: { type: "number" },
        paymentDate: { type: "string" },
        workflowStage: { type: "string", enum: ["before", "after", "promoted"] },
        reportSubmitted: { type: "boolean" },
        reportSubmittedAt: { type: "string" },
        satisfactionMemo: { type: "string" },
        improvementMemo: { type: "string" },
        blogWritten: { type: "boolean" },
        blogUrl: { type: "string" },
        afterMemo: { type: "string" },
        participantReaction: { type: "string" },
        instructorMemo: { type: "string" },
        memorableQuestion: { type: "string" },
      },
      required: ["lectureId"],
      additionalProperties: false,
    },
  },
  {
    name: "toggle_todo",
    description:
      "특정 할일의 완료 상태를 토글하거나 지정한 완료 상태(done)로 변경합니다.",
    inputSchema: {
      type: "object",
      properties: {
        todoId: { type: "string", description: "대상 할일 ID (필수)" },
        done: {
          type: "boolean",
          description: "명시적 완료 상태 (생략 시 현재 상태의 반대로 토글)",
        },
      },
      required: ["todoId"],
      additionalProperties: false,
    },
  },
  {
    name: "add_contact_log",
    description: "특정 강의에 담당자 연락/협의 기록을 추가합니다.",
    inputSchema: {
      type: "object",
      properties: {
        lectureId: { type: "string", description: "연결할 강의 ID (필수)" },
        content: { type: "string", description: "연락/협의 내용 (필수)" },
        channel: {
          type: "string",
          description: "소통 채널 (phone, sms, kakao, email, meeting, other 등)",
        },
        topic: {
          type: "string",
          description: "주제 (schedule, fee, content, logistics, general 등)",
        },
        title: { type: "string", description: "요약 제목" },
        contactName: { type: "string", description: "상대방 이름" },
        contactValue: { type: "string", description: "연락처/이메일" },
        important: { type: "boolean", description: "중요 표시 여부" },
        occurredAt: { type: "string", description: "발생 시각 ISO 문자열" },
      },
      required: ["lectureId", "content"],
      additionalProperties: false,
    },
  },
  {
    name: "save_message_draft",
    description:
      "특정 강의의 문자 초안(reminder, confirm, thankyou, custom)을 저장합니다. 기존 초안 수정 시 expectedUpdatedAt을 함께 전달해야 하며, 충돌 시 최신 초안 정보와 함께 오류를 반환합니다.",
    inputSchema: {
      type: "object",
      properties: {
        lectureId: { type: "string", description: "대상 강의 ID (필수)" },
        messageType: {
          type: "string",
          enum: ["reminder", "confirm", "thankyou", "custom"],
          description: "문자 유형 (필수)",
        },
        content: { type: "string", description: "초안 본문" },
        isCleared: { type: "boolean", description: "초안 비우기 여부" },
        expectedUpdatedAt: {
          type: ["string", "null"],
          description: "낙관적 락 검증용 이전 updatedAt 값",
        },
      },
      required: ["lectureId", "messageType"],
      additionalProperties: false,
    },
  },
];

const ALLOWED_TOOL_NAMES = new Set(MCP_TOOLS.map((tool) => tool.name));

export function isAllowedMcpTool(name: string): boolean {
  return ALLOWED_TOOL_NAMES.has(name);
}

interface AuditLogEntry {
  timestamp: string;
  actor: "ai";
  tool: string;
  targetId: string | null;
  ok: boolean;
  error?: string;
}

function logWriteAudit(entry: Omit<AuditLogEntry, "timestamp" | "actor">): void {
  const payload: AuditLogEntry = {
    timestamp: new Date().toISOString(),
    actor: "ai",
    ...entry,
  };
  console.log(JSON.stringify(payload));
}

function readRequiredString(args: Record<string, unknown>, key: string): string {
  const value = args[key];
  if (typeof value !== "string" || !value.trim()) {
    throw new HttpError(400, `필수 문자열 파라미터 '${key}'가 비어 있습니다.`);
  }
  return value.trim();
}

function readOptionalString(args: Record<string, unknown>, key: string): string | undefined {
  const value = args[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") {
    throw new HttpError(400, `파라미터 '${key}'는 문자열이어야 합니다.`);
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

export async function executeMcpTool(
  db: D1Database,
  userId: string,
  name: string,
  rawArgs: Record<string, unknown> = {}
): Promise<McpToolCallResult> {
  if (!isAllowedMcpTool(name)) {
    logWriteAudit({
      tool: name,
      targetId: null,
      ok: false,
      error: "Blocked or unknown tool",
    });
    throw new HttpError(403, `허용되지 않거나 존재하지 않는 도구입니다: ${name}`);
  }

  // 앱과 동일한 서버 유지보수 규칙(30일 휴지통 purge, 지난 강의 자동 after 전환) 적용
  await runMaintenance(db, userId);

  switch (name) {
    case "list_lectures": {
      const fromDate = readOptionalString(rawArgs, "fromDate");
      const toDate = readOptionalString(rawArgs, "toDate");
      const workflowStage = readOptionalString(rawArgs, "workflowStage");
      const organization = readOptionalString(rawArgs, "organization");

      let lectures = await listActiveLectures(db, userId);
      if (fromDate) {
        lectures = lectures.filter((lecture) => lecture.date >= fromDate);
      }
      if (toDate) {
        lectures = lectures.filter((lecture) => lecture.date <= toDate);
      }
      if (workflowStage) {
        lectures = lectures.filter((lecture) => lecture.workflowStage === workflowStage);
      }
      if (organization) {
        const keyword = organization.toLowerCase();
        lectures = lectures.filter((lecture) =>
          lecture.organization.toLowerCase().includes(keyword)
        );
      }

      return toolSuccess({
        count: lectures.length,
        lectures,
      });
    }

    case "get_lecture_detail": {
      const lectureId = readRequiredString(rawArgs, "lectureId");
      const lecture = await getLectureById(db, userId, lectureId);
      if (!lecture || lecture.deleted_at !== null) {
        return toolError("해당 강의를 찾을 수 없습니다.", { lectureId });
      }

      const [todos, workTasks, contactLogs, smsHistory, messageDrafts] = await Promise.all([
        listTodos(db, userId, lectureId),
        listWorkTasks(db, userId, lectureId),
        listContactLogs(db, userId, lectureId),
        listSmsHistory(db, userId, lectureId),
        listMessageDraftsForLecture(db, userId, lectureId),
      ]);

      return toolSuccess({
        lecture,
        todos,
        workTasks,
        contactLogs,
        smsHistory,
        messageDrafts,
      });
    }

    case "list_todos": {
      const lectureId = readOptionalString(rawArgs, "lectureId");
      const hasDoneFilter = Object.prototype.hasOwnProperty.call(rawArgs, "done") && rawArgs.done !== undefined;
      if (hasDoneFilter && typeof rawArgs.done !== "boolean") {
        return toolError("파라미터 'done'은 boolean이어야 합니다.");
      }

      let todos = await listTodos(db, userId, lectureId);
      if (hasDoneFilter) {
        todos = todos.filter((todo) => todo.done === rawArgs.done);
      }

      return toolSuccess({
        count: todos.length,
        todos,
      });
    }

    case "get_instructor_profile": {
      const profile = await getProfile(db, userId);
      return toolSuccess({ profile });
    }

    case "create_lecture": {
      try {
        const organization = readRequiredString(rawArgs, "organization");
        const title = readRequiredString(rawArgs, "title");
        const date = readRequiredString(rawArgs, "date");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          throw new HttpError(400, "date는 YYYY-MM-DD 형식이어야 합니다.");
        }

        const created = await createLecture(db, userId, {
          ...rawArgs,
          organization,
          title,
          date,
        });

        logWriteAudit({ tool: name, targetId: created.id, ok: true });
        return toolSuccess({ lecture: created });
      } catch (error) {
        const message = error instanceof Error ? error.message : "강의 등록에 실패했습니다.";
        logWriteAudit({ tool: name, targetId: null, ok: false, error: message });
        return toolError(message);
      }
    }

    case "update_lecture": {
      const lectureId = typeof rawArgs.lectureId === "string" ? rawArgs.lectureId.trim() : "";
      try {
        if (!lectureId) {
          throw new HttpError(400, "필수 문자열 파라미터 'lectureId'가 비어 있습니다.");
        }
        const existing = await getLectureById(db, userId, lectureId);
        if (!existing || existing.deleted_at !== null) {
          throw new HttpError(404, "수정할 수 있는 활성 강의가 없습니다.");
        }

        const { lectureId: _ignored, ...patch } = rawArgs;
        const updated = await updateLecture(db, userId, lectureId, patch);

        logWriteAudit({ tool: name, targetId: updated.id, ok: true });
        return toolSuccess({ lecture: updated });
      } catch (error) {
        const message = error instanceof Error ? error.message : "강의 수정에 실패했습니다.";
        logWriteAudit({ tool: name, targetId: lectureId || null, ok: false, error: message });
        return toolError(message, lectureId ? { lectureId } : undefined);
      }
    }

    case "toggle_todo": {
      const todoId = typeof rawArgs.todoId === "string" ? rawArgs.todoId.trim() : "";
      try {
        if (!todoId) {
          throw new HttpError(400, "필수 문자열 파라미터 'todoId'가 비어 있습니다.");
        }

        let nextDone: boolean;
        if (typeof rawArgs.done === "boolean") {
          nextDone = rawArgs.done;
        } else if (rawArgs.done === undefined) {
          const todos = await listTodos(db, userId);
          const current = todos.find((item) => item.id === todoId);
          if (!current) {
            throw new HttpError(404, "대상 할 일을 찾을 수 없습니다.");
          }
          nextDone = !current.done;
        } else {
          throw new HttpError(400, "파라미터 'done'은 boolean이어야 합니다.");
        }

        const updated = await updateTodo(db, userId, todoId, { done: nextDone });
        logWriteAudit({ tool: name, targetId: updated.id, ok: true });
        return toolSuccess({ todo: updated });
      } catch (error) {
        const message = error instanceof Error ? error.message : "할일 상태 변경에 실패했습니다.";
        logWriteAudit({ tool: name, targetId: todoId || null, ok: false, error: message });
        return toolError(message, todoId ? { todoId } : undefined);
      }
    }

    case "add_contact_log": {
      const lectureId = typeof rawArgs.lectureId === "string" ? rawArgs.lectureId.trim() : "";
      try {
        if (!lectureId) {
          throw new HttpError(400, "필수 문자열 파라미터 'lectureId'가 비어 있습니다.");
        }
        const content = readRequiredString(rawArgs, "content");
        const existing = await getLectureById(db, userId, lectureId);
        if (!existing || existing.deleted_at !== null) {
          throw new HttpError(404, "연결할 활성 강의를 찾을 수 없습니다.");
        }

        const created = await createContactLog(db, userId, {
          ...rawArgs,
          lectureId,
          content,
        });

        logWriteAudit({ tool: name, targetId: created.id, ok: true });
        return toolSuccess({ contactLog: created });
      } catch (error) {
        const message = error instanceof Error ? error.message : "연락 기록 추가에 실패했습니다.";
        logWriteAudit({ tool: name, targetId: lectureId || null, ok: false, error: message });
        return toolError(message, lectureId ? { lectureId } : undefined);
      }
    }

    case "save_message_draft": {
      const lectureId = typeof rawArgs.lectureId === "string" ? rawArgs.lectureId.trim() : "";
      const messageType = typeof rawArgs.messageType === "string" ? rawArgs.messageType.trim() : "";
      const fallbackTarget = lectureId && messageType ? `${lectureId}:${messageType}` : lectureId || null;

      try {
        if (!lectureId) {
          throw new HttpError(400, "필수 문자열 파라미터 'lectureId'가 비어 있습니다.");
        }
        if (!messageType) {
          throw new HttpError(400, "필수 문자열 파라미터 'messageType'이 비어 있습니다.");
        }

        const existing = await getLectureById(db, userId, lectureId);
        if (!existing || existing.deleted_at !== null) {
          throw new HttpError(404, "연결할 활성 강의를 찾을 수 없습니다.");
        }

        const saved = await saveMessageDraft(db, userId, {
          lectureId,
          messageType,
          content: typeof rawArgs.content === "string" ? rawArgs.content : "",
          isCleared: Boolean(rawArgs.isCleared),
          expectedUpdatedAt:
            typeof rawArgs.expectedUpdatedAt === "string" ? rawArgs.expectedUpdatedAt : null,
        });

        logWriteAudit({ tool: name, targetId: saved.id, ok: true });
        return toolSuccess({ draft: saved });
      } catch (error) {
        if (error instanceof HttpError && error.status === 409) {
          logWriteAudit({ tool: name, targetId: fallbackTarget, ok: false, error: error.message });
          return toolError(
            "낙관적 락 충돌(409): 문자 초안이 다른 곳에서 먼저 수정되었습니다. latest.updatedAt 값을 expectedUpdatedAt으로 전달해 다시 시도하세요.",
            {
              conflict: true,
              status: 409,
              latest: error.extra?.latest ?? null,
            }
          );
        }

        const message = error instanceof Error ? error.message : "문자 초안 저장에 실패했습니다.";
        logWriteAudit({ tool: name, targetId: fallbackTarget, ok: false, error: message });
        return toolError(message, fallbackTarget ? { targetId: fallbackTarget } : undefined);
      }
    }

    default:
      throw new HttpError(403, `허용되지 않거나 존재하지 않는 도구입니다: ${name}`);
  }
}
