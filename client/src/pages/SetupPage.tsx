import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useSupabase } from "@/contexts/SupabaseContext";
import { API_BASE_URL, apiClient } from "@/lib/apiClient";
import { copyToClipboard } from "@/utils/nativeBridge";
import {
  AlertTriangle,
  CheckCircle2,
  Clipboard,
  Loader2,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

type SetupStatus = "normal" | "missing" | "error";

interface HealthResponse {
  status: string;
  db?: string;
}

interface NaverHealthResponse {
  configured: boolean;
  naverApiKeyIdExists?: boolean;
  naverApiKeyExists?: boolean;
  error?: string;
}

interface KakaoHealthResponse {
  configured: boolean;
  kakaoRestApiKeyExists?: boolean;
  error?: string;
}

const REQUIRED_ENV_NAMES = [
  "VITE_API_BASE_URL",
  "NAVER_MAPS_CLIENT_ID",
  "NAVER_MAPS_CLIENT_SECRET",
  "KAKAO_REST_API_KEY",
];

export default function SetupPage() {
  const { profile, loading, error } = useSupabase();
  const { user } = useAuth();
  const [apiStatus, setApiStatus] = useState<SetupStatus>("missing");
  const [apiMessage, setApiMessage] = useState("확인 중입니다.");
  const [naverStatus, setNaverStatus] = useState<SetupStatus>("missing");
  const [naverMessage, setNaverMessage] = useState("확인 중입니다.");
  const [kakaoStatus, setKakaoStatus] = useState<SetupStatus>("missing");
  const [kakaoMessage, setKakaoMessage] = useState("확인 중입니다.");
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function checkSetup() {
      setChecking(true);
      await Promise.all([checkWorkersApi(mounted), checkNaver(mounted), checkKakao(mounted)]);
      if (mounted) setChecking(false);
    }

    void checkSetup();

    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const profileStatus = useMemo((): SetupStatus => {
    if (loading) return "missing";
    if (error) return "error";
    if (!profile) return "missing";
    return profile.name || profile.phone || profile.email ? "normal" : "missing";
  }, [error, loading, profile]);

  const addressStatus = useMemo((): SetupStatus => {
    if (loading) return "missing";
    if (error) return "error";
    return profile?.homeAddress?.trim() ? "normal" : "missing";
  }, [error, loading, profile?.homeAddress]);

  async function checkWorkersApi(mounted: boolean) {
    try {
      const [health, me] = await Promise.all([
        apiClient.get<HealthResponse>("/api/health", { auth: false }),
        apiClient.get<{ user: { id: string; role: string } }>("/api/auth/me"),
      ]);
      if (!mounted) return;

      if (health.status !== "ok" || health.db !== "connected") {
        setApiStatus("error");
        setApiMessage("Workers 백엔드 또는 D1 데이터베이스 연결 상태가 비정상입니다.");
        return;
      }

      setApiStatus("normal");
      setApiMessage(`Workers API(${API_BASE_URL}) 및 D1 연결 정상 (인증: ${me.user?.id ?? "owner"})`);
    } catch (apiErr) {
      if (!mounted) return;
      setApiStatus("error");
      setApiMessage(
        apiErr instanceof Error ? apiErr.message : "Workers API 연결을 확인하지 못했습니다."
      );
    }
  }

  async function checkNaver(mounted: boolean) {
    try {
      const body = await apiClient.get<NaverHealthResponse>("/api/naver-directions?health=1");
      if (!mounted) return;

      if (!body.configured) {
        setNaverStatus("missing");
        setNaverMessage("NAVER_MAPS_CLIENT_ID 또는 NAVER_MAPS_CLIENT_SECRET이 Workers 환경변수에 없습니다.");
        return;
      }

      setNaverStatus("normal");
      setNaverMessage("네이버 Maps API Workers 환경변수가 설정되어 있습니다.");
    } catch (naverError) {
      if (!mounted) return;
      setNaverStatus("error");
      setNaverMessage(naverError instanceof Error ? naverError.message : "네이버 Maps API 설정 확인에 실패했습니다.");
    }
  }

  async function checkKakao(mounted: boolean) {
    try {
      const body = await apiClient.get<KakaoHealthResponse>("/api/kakao-places?health=1");
      if (!mounted) return;

      if (!body.configured) {
        setKakaoStatus("missing");
        setKakaoMessage("KAKAO_REST_API_KEY가 Workers 환경변수에 없습니다.");
        return;
      }

      setKakaoStatus("normal");
      setKakaoMessage("카카오 Local API Workers 환경변수가 설정되어 있습니다.");
    } catch (kakaoError) {
      if (!mounted) return;
      setKakaoStatus("error");
      setKakaoMessage(kakaoError instanceof Error ? kakaoError.message : "카카오 Local API 설정 확인에 실패했습니다.");
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-6">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">설정 점검</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Cloudflare Workers API 연결, 외부 지도 프록시 키, 기본 강사 프로필 상태를 한 화면에서 확인합니다.
          </p>
        </div>
        <Button variant="outline" onClick={() => copyText(REQUIRED_ENV_NAMES.join("\n"), "환경변수 이름을 복사했습니다.")}>
          <Clipboard className="mr-1.5 h-4 w-4" />
          필수 환경변수 복사
        </Button>
      </div>

      <div className="mb-4 rounded-lg border border-border bg-card p-4">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold text-foreground">연결 대상 Workers API</h2>
          <code className="rounded bg-muted px-2 py-1 font-mono text-xs text-foreground">{API_BASE_URL}</code>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {REQUIRED_ENV_NAMES.map((name) => (
            <button
              key={name}
              onClick={() => copyText(name, `${name}을 복사했습니다.`)}
              className="flex items-center justify-between rounded-md border border-border bg-muted/30 px-3 py-2 text-left font-mono text-xs hover:border-primary/40"
            >
              <span>{name}</span>
              <Clipboard className="h-3.5 w-3.5 text-muted-foreground" />
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          VITE_API_BASE_URL은 프론트엔드 설정이며, 네이버/카카오 API 키는 Cloudflare Workers 환경변수(.dev.vars 또는 Wrangler Secrets)에서만 읽습니다.
        </p>
      </div>

      <div className="grid gap-3">
        <SetupRow
          title="Workers API / D1 연결"
          status={apiStatus}
          message={apiMessage}
          action="VITE_API_BASE_URL 설정과 로컬/원격 Workers 서버 실행 상태를 확인하세요."
        />
        <SetupRow
          title="네이버 Maps API 환경변수"
          status={naverStatus}
          message={naverMessage}
          action="Workers 환경변수에 NAVER_MAPS_CLIENT_ID, NAVER_MAPS_CLIENT_SECRET을 입력하세요."
        />
        <SetupRow
          title="카카오 Local API 환경변수"
          status={kakaoStatus}
          message={kakaoMessage}
          action="Workers 환경변수에 KAKAO_REST_API_KEY를 입력하세요."
        />
        <SetupRow
          title="강사 프로필"
          status={profileStatus}
          message={
            loading
              ? "프로필을 불러오는 중입니다."
              : error
                ? error
                : profileStatus === "normal"
                  ? "강사 프로필 기본 정보가 입력되어 있습니다."
                  : "강사 이름, 전화번호 또는 이메일이 아직 입력되지 않았습니다."
          }
          action="왼쪽 메뉴의 강사 프로필 페이지에서 이름, 연락처, 이메일을 입력하세요."
        />
        <SetupRow
          title="집 주소"
          status={addressStatus}
          message={
            loading
              ? "프로필을 불러오는 중입니다."
              : error
                ? error
                : addressStatus === "normal"
                  ? "출발지로 사용할 집 주소가 입력되어 있습니다."
                  : "길찾기 출발지로 사용할 집 주소가 없습니다."
          }
          action="강사 프로필 페이지에서 출발 주소를 입력하세요. 거리/시간 계산의 출발지로 사용됩니다."
        />
      </div>

      {checking && (
        <div className="mt-4 inline-flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          설정 상태를 확인하는 중입니다.
        </div>
      )}
    </div>
  );
}

function SetupRow({
  title,
  status,
  message,
  action,
}: {
  title: string;
  status: SetupStatus;
  message: string;
  action: string;
}) {
  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <StatusIcon status={status} />
            <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{message}</p>
          {status !== "normal" && <p className="mt-2 text-xs leading-relaxed text-foreground/80">{action}</p>}
        </div>
        <StatusBadge status={status} />
      </div>
    </section>
  );
}

function StatusIcon({ status }: { status: SetupStatus }) {
  if (status === "normal") return <CheckCircle2 className="h-4 w-4 text-green-600" />;
  if (status === "error") return <XCircle className="h-4 w-4 text-red-600" />;
  return <AlertTriangle className="h-4 w-4 text-amber-600" />;
}

function StatusBadge({ status }: { status: SetupStatus }) {
  const label = {
    normal: "정상",
    missing: "미설정",
    error: "오류",
  } satisfies Record<SetupStatus, string>;

  const className = {
    normal: "border-green-200 bg-green-50 text-green-700",
    missing: "border-amber-200 bg-amber-50 text-amber-700",
    error: "border-red-200 bg-red-50 text-red-700",
  } satisfies Record<SetupStatus, string>;

  return (
    <span className={`inline-flex shrink-0 items-center rounded-md border px-2 py-1 text-xs font-semibold ${className[status]}`}>
      {label[status]}
    </span>
  );
}

async function copyText(text: string, successMessage: string) {
  try {
    await copyToClipboard(text);
    toast.success(successMessage);
  } catch {
    toast.error("복사에 실패했습니다.");
  }
}
