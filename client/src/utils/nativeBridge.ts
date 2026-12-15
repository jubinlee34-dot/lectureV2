import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { Clipboard } from "@capacitor/clipboard";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

export interface ExportTextFileOptions {
  content: string;
  filename: string;
  mimeType: string;
  shareTitle?: string;
}

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

function isShareCanceledError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const message = error.message.toLowerCase();
  return (
    message.includes("cancel") ||
    message.includes("abort") ||
    message.includes("dismiss")
  );
}

/**
 * 텍스트 파일(CSV, ICS 등)을 내보낸다.
 * - 웹: 기존 Blob 다운로드 유지
 * - 네이티브(Capacitor Android/iOS): 캐시 디렉토리에 저장 후 시스템 공유 시트 호출
 */
export async function exportTextFile({
  content,
  filename,
  mimeType,
  shareTitle,
}: ExportTextFileOptions): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const safeFilename = filename.replace(/[\\/:*?"<>|]/g, "_");
    const written = await Filesystem.writeFile({
      path: safeFilename,
      data: content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
      recursive: true,
    });

    const uri =
      written.uri ||
      (
        await Filesystem.getUri({
          path: safeFilename,
          directory: Directory.Cache,
        })
      ).uri;

    try {
      await Share.share({
        title: shareTitle ?? safeFilename,
        files: [uri],
        dialogTitle: shareTitle ?? "파일 내보내기",
      });
    } catch (error) {
      if (!isShareCanceledError(error)) {
        throw error;
      }
    }
    return;
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * 클립보드에 텍스트를 복사한다.
 * - 네이티브: @capacitor/clipboard 사용
 * - 웹: navigator.clipboard.writeText + execCommand 폴백
 */
export async function copyToClipboard(text: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await Clipboard.write({ string: text });
    return;
  }

  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  document.body.removeChild(textarea);
  if (!copied) {
    throw new Error("클립보드 복사에 실패했습니다.");
  }
}

/**
 * 외부 URL을 연다.
 * - sms:/tel: 스킴은 OS 기본 핸들러로 전달
 * - 네이티브: @capacitor/browser 사용
 * - 웹: window.open(..., "_blank", "noopener,noreferrer") 유지
 */
export async function openExternalUrl(url: string): Promise<void> {
  if (/^(sms:|tel:)/i.test(url)) {
    window.location.href = url;
    return;
  }

  if (Capacitor.isNativePlatform()) {
    await Browser.open({ url });
    return;
  }

  window.open(url, "_blank", "noopener,noreferrer");
}
