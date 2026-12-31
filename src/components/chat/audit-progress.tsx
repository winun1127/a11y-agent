"use client";

import { CheckCircleIcon, ChevronDownIcon, CircleIcon, XCircleIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Task, TaskContent, TaskTrigger } from "@/components/ai-elements/task";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import type { LogLine, Run, StageState } from "@/lib/conversation";
import type { Stage } from "@/lib/types";
import { cn } from "@/lib/utils";

const STAGES: [Stage, string, string][] = [
  ["open", "페이지 열기", "코드"],
  ["collect", "요소를 고르고 재기", "코드"],
  ["judge", "보고 판단하기", "Agent"],
  ["operate", "눌러 보기", "코드, Agent"],
  ["write", "수정 코드 쓰기", "Agent"],
  ["verify", "적용해 다시 검사하기", "코드, Agent"],
];

function Logs({ lines, follow }: { lines: LogLine[]; follow: boolean }) {
  const box = useRef<HTMLUListElement>(null);
  useEffect(() => { if (follow && box.current) box.current.scrollTop = box.current.scrollHeight; }, [lines.length, follow]);
  return (
    <ul ref={box} tabIndex={0} aria-label="단계 기록" className="max-h-72 space-y-2 overflow-y-auto rounded-sm pr-2 text-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
      {lines.map((l, i) => (
        <li key={i} className="flex items-start gap-2">
          <Badge variant={l.by === "agent" ? "default" : "outline"} className="w-12 shrink-0">{l.by === "agent" ? "Agent" : "코드"}</Badge>
          <span className="min-w-0 pt-0.5"><span className="font-medium">{l.text}</span>{l.detail && <span className={cn("block text-muted-foreground", l.tone === "fail" && "text-destructive", l.tone === "pass" && "text-green-700")}>{l.detail}</span>}</span>
        </li>
      ))}
    </ul>
  );
}

function StageRow({ name, who, state, lines, halted }: { name: string; who: string; state?: StageState; lines: LogLine[]; halted: boolean }) {
  const running = state?.state === "start" && !halted;
  // 진행 중에는 펼쳐 두고 끝나면 한 번 접습니다. 그 뒤로 여닫는 것은 사용자가 정합니다.
  const [open, setOpen] = useState(running);
  const [was, setWas] = useState(running);
  if (was !== running) { setWas(running); setOpen(running); }
  const head = (
    <>
      {running ? <Spinner aria-label="진행 중" /> : state?.state === "done" ? <CheckCircleIcon aria-label="끝남" className="size-4 shrink-0 text-green-700" /> : state ? <XCircleIcon aria-label="멈춤" className="size-4 shrink-0 text-destructive" /> : <CircleIcon aria-label="대기" className="size-4 shrink-0 text-muted-foreground" />}
      {running ? <Shimmer as="span" className="font-medium">{name}</Shimmer> : <span className={cn("font-medium", !state && "text-muted-foreground")}>{name}</span>}
      <span className="min-w-0 flex-1 truncate text-right text-xs text-muted-foreground">{state?.note ?? who}</span>
    </>
  );
  if (!lines.length) return <div className="flex items-center gap-2 pr-6 text-sm">{head}</div>;
  return (
    <Task open={open} onOpenChange={setOpen}>
      <TaskTrigger title={name}>
        <button type="button" className="group flex w-full items-center gap-2 rounded-sm text-left text-sm hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          {head}
          <ChevronDownIcon aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
        </button>
      </TaskTrigger>
      <TaskContent className="[&>div]:mt-2 [&>div]:mb-2 [&>div]:ml-2"><Logs lines={lines} follow={running} /></TaskContent>
    </Task>
  );
}

export function AuditProgress({ run }: { run: Run }) {
  const halted = !!run.error;
  const done = run.report ? STAGES.length : STAGES.filter(([s]) => run.stages[s]?.state === "done").length;
  const now = STAGES.findLast(([s]) => run.stages[s]);
  return (
    <div className="w-full space-y-3 rounded-md border p-3">
      <p className="flex justify-between text-sm font-medium"><span>진단 현황</span><span className="tabular-nums text-muted-foreground">{done}/{STAGES.length}</span></p>
      <Progress value={(done / STAGES.length) * 100} aria-label="전체 진행" aria-valuetext={`${STAGES.length}단계 중 ${done}단계 완료`} />
      <p className="sr-only" role="status">{now && !halted && !run.report ? `${now[1]} ${run.stages[now[0]]!.state === "done" ? "끝남" : "시작"}` : ""}</p>
      <ul className="space-y-2" aria-live="off">
        {STAGES.map(([id, name, who]) => <li key={id}><StageRow name={name} who={who} state={run.stages[id]} lines={run.logs.filter((l) => l.stage === id)} halted={halted} /></li>)}
      </ul>
    </div>
  );
}
