"use client";

import { CheckIcon, ChevronRightIcon, CopyIcon, ShieldCheckIcon } from "lucide-react";
import { useState } from "react";
import { Message, MessageAction, MessageActions, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Tool, ToolContent, ToolHeader, ToolInput } from "@/components/ai-elements/tool";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { AuditTurn, ToolCall, Turn } from "@/lib/conversation";
import { SAMPLES, SEVERITY, type Report } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AuditProgress } from "./audit-progress";

const Copy = ({ text, end }: { text: string; end?: boolean }) => {
  const [copied, setCopied] = useState(false);
  return (
    <MessageActions className={cn(end && "justify-end")}>
      <MessageAction label={copied ? "복사했습니다" : "복사"} tooltip="복사" onClick={() => navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => {})}>{copied ? <CheckIcon /> : <CopyIcon />}</MessageAction>
    </MessageActions>
  );
};

const ToolRow = ({ t }: { t: ToolCall }) => (
  <Tool className="mb-0">
    <ToolHeader type="dynamic-tool" toolName={t.name} state={t.output === undefined ? "input-available" : t.failed ? "output-error" : "output-available"} />
    <ToolContent>
      <ToolInput input={t.input} />
      {t.output && <div className="space-y-2"><h4 className="text-xs font-medium text-muted-foreground">결과</h4><p className={cn("rounded-md bg-muted/50 p-3 text-xs whitespace-pre-wrap", t.failed && "bg-destructive/10 text-destructive")}>{t.output}</p></div>}
    </ToolContent>
  </Tool>
);

export function summary(r: Report): string {
  const count = (["critical", "serious", "moderate"] as const).map((s) => [s, r.findings.filter((f) => f.severity === s).length] as const).filter(([, n]) => n);
  const verified = r.findings.filter((f) => f.verification.state === "verified").length;
  const open = r.review.reduce((n, v) => n + v.places.length, 0);
  return [
    r.findings.length ? `**문제 ${r.findings.length}건을 찾았습니다.** ${count.map(([s, n]) => `${SEVERITY[s]} ${n}건`).join(", ")}입니다.` : open ? "**확정된 문제는 없습니다.**" : "**문제를 찾지 못했습니다.**",
    verified > 0 && `수정 코드 ${verified}건은 페이지에 적용해 다시 검사했고 통과했습니다.`,
    open > 0 && `${open}곳은 사람이 확인해야 합니다.`,
  ].filter(Boolean).join(" ");
}

function Audit({ turn, open, onOpen }: { turn: AuditTurn; open: boolean; onOpen: () => void }) {
  const { run } = turn;
  const name = "sample" in run.target ? SAMPLES[run.target.sample].name : run.target.url;
  return (
    <>
      <Message from="assistant"><MessageContent><p className="break-all">{name} 페이지를 진단하겠습니다.</p></MessageContent></Message>
      {run.notice && <Alert><AlertDescription className="text-foreground">{run.notice}</AlertDescription></Alert>}
      <AuditProgress run={run} />
      {run.error && <Alert variant="destructive"><AlertDescription>{run.error}</AlertDescription></Alert>}
      {run.report && <Message from="assistant"><MessageContent><MessageResponse>{summary(run.report)}</MessageResponse></MessageContent></Message>}
      {(run.report || (run.shot && !run.error)) && (
        <Button variant="outline" aria-pressed={open} onClick={onOpen} className="h-auto w-full justify-start gap-3 p-3 text-left whitespace-normal">
          <ShieldCheckIcon className="size-5 text-muted-foreground" />
          <span className="min-w-0 flex-1"><span className="block">{run.report ? "접근성 진단 보고서" : "진단하는 화면"}</span><span className="block truncate text-xs font-normal text-muted-foreground">{name}</span></span>
          <ChevronRightIcon className="text-muted-foreground" />
        </Button>
      )}
    </>
  );
}

export function ChatMessage({ turn, open, onOpen }: { turn: Turn; open: boolean; onOpen: () => void }) {
  if (turn.role === "user") return <div className="group/turn"><Message from="user"><MessageContent><p className="whitespace-pre-wrap break-words">{turn.text}</p></MessageContent></Message><Copy text={turn.text} end /></div>;
  if (turn.kind === "audit") return <Audit turn={turn} open={open} onOpen={onOpen} />;
  return (
    <>
      {turn.tools.map((t) => <ToolRow key={t.id} t={t} />)}
      {turn.text && <div><Message from="assistant"><MessageContent><MessageResponse>{turn.text}</MessageResponse></MessageContent></Message>{turn.done && <Copy text={turn.text} />}</div>}
      {!turn.text && !turn.done && <Shimmer className="text-sm">{turn.tools.length ? "확인하고 있습니다" : "생각하고 있습니다"}</Shimmer>}
      {turn.error && <Alert variant="destructive"><AlertDescription>{turn.error}</AlertDescription></Alert>}
    </>
  );
}
