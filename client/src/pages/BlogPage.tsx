import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useLectures } from "@/hooks/useLectures";
import { copyToClipboard } from "@/utils/nativeBridge";
import { generateBlogDraft } from "@/utils/templates";
import { ArrowLeft, Check, Copy, MessageSquare, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useLocation, useParams } from "wouter";

export default function BlogPage() {
  const [, navigate] = useLocation();
  const { id } = useParams<{ id: string }>();
  const { getLectureById, loading } = useLectures();
  const lecture = getLectureById(id);
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (lecture) setText(generateBlogDraft(lecture));
  }, [lecture]);

  // 초기 로드 중에는 lectures가 비어 있어 조회가 실패한다.
  // 아직 모르는 것과 실제로 없는 것을 구분한다.
  if (loading && !lecture) {
    return (
      <div className="mx-auto max-w-3xl p-6 text-center">
        <p className="text-muted-foreground">강의를 불러오는 중입니다…</p>
      </div>
    );
  }

  if (!lecture) {
    return (
      <div className="mx-auto max-w-3xl p-6 text-center">
        <p className="text-muted-foreground">강의를 찾을 수 없습니다.</p>
        <button onClick={() => navigate("/lectures")} className="mt-4 text-sm text-primary hover:underline">강의 목록으로 돌아가기</button>
      </div>
    );
  }

  const copy = async () => {
    try {
      await copyToClipboard(text);
      setCopied(true);
      toast.success("블로그 초안을 클립보드에 복사했습니다.");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("클립보드 복사에 실패했습니다.");
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-5 sm:px-6 sm:py-6">
      <button onClick={() => navigate(`/lectures/${id}`)} className="mb-6 flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" />
        강의 상세로 돌아가기
      </button>
      <div className="mb-6">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
          <MessageSquare className="h-6 w-6 text-primary" />
          블로그 초안
        </h1>
        <p className="mt-0.5 text-sm text-muted-foreground">{lecture.title} 홍보 글 초안입니다.</p>
      </div>
      <Textarea value={text} onChange={(e) => setText(e.target.value)} className="min-h-[500px] font-mono text-sm leading-relaxed" />
      <div className="mt-4 flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={() => setText(generateBlogDraft(lecture))}>
          <RefreshCw className="mr-2 h-3.5 w-3.5" />
          재생성
        </Button>
        <Button size="sm" onClick={copy}>
          {copied ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
          전체 복사
        </Button>
      </div>
    </div>
  );
}
