import type { SmsHistory, SmsType } from "@/types/lecture";
import { apiClient } from "@/lib/apiClient";

export async function recordSmsHistory(
  lectureId: string,
  type: SmsType,
  recipient: string,
  content: string
): Promise<SmsHistory> {
  const { smsHistory: savedRecord } = await apiClient.post<{ smsHistory: SmsHistory }>(
    "/api/sms-history",
    {
      lectureId,
      type,
      recipient,
      content,
    }
  );

  window.dispatchEvent(
    new CustomEvent("supabase-sms-added", {
      detail: savedRecord,
    })
  );

  return savedRecord;
}
