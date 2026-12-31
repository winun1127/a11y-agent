"use client";

import { ShieldCheckIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Conversation, ConversationContent, ConversationEmptyState, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { PromptInput, PromptInputBody, PromptInputFooter, PromptInputSubmit, PromptInputTextarea, PromptInputTools } from "@/components/ai-elements/prompt-input";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import { ReportArtifact } from "@/components/artifact";
import { ChatMessage } from "@/components/chat/chat-message";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAgent } from "@/hooks/use-agent";
import { useIsMobile } from "@/hooks/use-mobile";
import type { AuditTurn, Turn } from "@/lib/conversation";
import { AppSidebar } from "./app-sidebar";

const START = ["ACME 마켓 접근성 진단해줘", "문제를 모두 고친 ACME 마켓도 진단해줘", "https://www.w3.org/WAI/ 접근성 진단해줘"];

/** 마지막 차례에 어울리는 다음 질문 */
function ideas(turns: Turn[]): string[] {
  const t = turns.at(-1);
  if (t?.role !== "assistant" || t.kind !== "audit" || !t.run.report) return [];
  const found = t.run.report.findings;
  const alt = found.find((f) => f.reason === "describes-look");
  const low = found.find((f) => f.check === "contrast");
  return [
    t.run.report.usedAgent && found.length > 0 && "무엇부터 고치면 좋을까요?",
    t.run.report.usedAgent && alt && `${alt.id}번 alt를 “찾기”로 바꾸면 통과하나요?`,
    t.run.report.usedAgent && low && `${low.id}번 글자색을 #888888로 하면 되나요?`,
    "sample" in t.run.target && (t.run.target.sample === "acme-shop" ? START[1] : START[0]),
  ].filter(Boolean) as string[];
}

export function App() {
  const agent = useAgent();
  const mobile = useIsMobile();
  const [input, setInput] = useState("");
  const [shown, setShown] = useState<string | null>(null);
  const [side, setSide] = useState(true);
  const c = agent.conversation;
  const turns = c?.turns ?? [];
  const working = !!c && agent.busy.has(c.id);
  const panel = turns.find((t): t is AuditTurn => t.id === shown && t.role === "assistant" && t.kind === "audit") ?? null;
  const visible = panel && (panel.run.report || !panel.run.error) ? panel : null;

  /** 보고서를 오른쪽에 엽니다. 화면이 넓지 않으면 사이드바를 접어 자리를 냅니다. */
  const show = (id: string | null) => { setShown(id); if (id && window.innerWidth < 1360) setSide(false); };
  const focusInput = () => requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>("textarea[name=message]")?.focus());
  const close = () => { setShown(null); focusInput(); };
  const send = (text: string) => {
    const audit = agent.send(text, shown ?? undefined);
    setInput("");
    if (audit && !mobile) show(audit);
  };
  const example = async () => { const id = await agent.openExample(); if (id && window.innerWidth >= 768) show(id); };
  const open = (id: string) => {
    agent.setActive(id);
    const last = agent.list.find((x) => x.id === id)?.turns.findLast((t) => t.role === "assistant" && t.kind === "audit");
    setShown(mobile ? null : (last?.id ?? null));
  };
  const fresh = () => { agent.setActive(null); setShown(null); focusInput(); };
  const ask = (text: string) => { setInput(text); if (mobile) setShown(null); focusInput(); };

  // 포트폴리오에서 #example로 들어오면 저장된 결과부터 보여 줍니다.
  const first = useRef(true);
  useEffect(() => { if (first.current && location.hash === "#example") example(); first.current = false; }); // eslint-disable-line react-hooks/exhaustive-deps

  const next = working ? [] : ideas(turns);
  const chat = (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-4xl flex-col">
      <Conversation key={c?.id ?? "new"} className="overflow-hidden" initial={c ? "instant" : false} aria-label="대화">
        <ConversationContent className="min-h-full gap-4">
          {!turns.length && (
            <>
              <ConversationEmptyState className="h-auto flex-1">
                <ShieldCheckIcon className="size-8 text-muted-foreground" />
                <div className="space-y-1">
                  <h2 className="font-medium">웹 접근성 진단 Agent</h2>
                  <p className="max-w-md text-sm text-muted-foreground">페이지를 열어 화면을 보고 키보드를 눌러 보며 진단합니다. 고친 코드는 그 페이지에 적용해 다시 검사합니다.</p>
                </div>
              </ConversationEmptyState>
              {agent.quota && !agent.quota.agent && <p className="rounded-md border bg-muted p-3 text-sm">지금은 Agent를 쓸 수 없어 코드 검사만 합니다. 그림의 뜻이나 메뉴 조작처럼 판단이 필요한 것은 ‘확인 필요’로 남습니다. 저장된 결과에서는 Agent가 진단한 보고서를 볼 수 있습니다.</p>}
              <Suggestions className="w-full flex-col items-stretch whitespace-normal">
                {START.map((s) => <Suggestion key={s} suggestion={s} onClick={send} className="h-auto min-h-9 w-full py-1.5 text-left whitespace-normal" />)}
                <Suggestion suggestion="기다리지 않고 저장된 진단 결과 보기" onClick={example} variant="secondary" className="h-auto min-h-9 w-full py-1.5 text-left whitespace-normal" />
              </Suggestions>
            </>
          )}
          {turns.map((t) => <ChatMessage key={t.id} turn={t} open={t.id === visible?.id} onOpen={() => (t.id === visible?.id ? close() : show(t.id))} />)}
          {next.length > 0 && <div className="flex flex-wrap gap-2">{next.map((s) => <Suggestion key={s} suggestion={s} onClick={send} className="h-auto min-h-8 py-1 text-left whitespace-normal" />)}</div>}
        </ConversationContent>
        <ConversationScrollButton aria-label="맨 아래로" />
      </Conversation>
      <PromptInput className="p-4 pt-2" onSubmit={() => { if (!working) send(input); }}>
        <PromptInputBody>
          <PromptInputTextarea aria-label="메시지" maxLength={1000} value={input} onChange={(e) => setInput(e.target.value)} placeholder={turns.length ? "보고서에 대해 묻거나 다른 주소를 보내세요" : "진단할 웹 페이지 주소를 보내세요"} />
        </PromptInputBody>
        <PromptInputFooter>
          <PromptInputTools><p className="px-1.5 text-xs text-muted-foreground">{agent.quota?.agent ? `오늘 ${agent.quota.mineLeft}번 더 진단할 수 있습니다. 한 번에 1분에서 4분쯤 걸립니다.` : "로그인 없이 열리는 페이지 한 장을 진단합니다."}</p></PromptInputTools>
          <PromptInputSubmit aria-label={working ? "멈추기" : "보내기"} status={working ? "streaming" : "ready"} onStop={agent.stop} />
        </PromptInputFooter>
      </PromptInput>
    </div>
  );
  const report = visible && <ReportArtifact key={visible.id} run={visible.run} onClose={close} onAsk={visible.run.report?.usedAgent ? ask : undefined} />;

  return (
    <TooltipProvider>
      <SidebarProvider open={side} onOpenChange={setSide} className="h-svh">
        <AppSidebar list={agent.list} active={agent.active} busy={agent.busy} onNew={fresh} onOpen={open} onRemove={agent.remove} onExample={example} />
        <SidebarInset className="min-h-0 min-w-0 overflow-hidden">
          <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
            <SidebarTrigger className="-ml-1" aria-label="사이드바 여닫기" />
            <h1 className="min-w-0 truncate text-sm font-medium">{c?.title ?? "새 대화"}</h1>
          </header>
          {mobile ? (
            <div className="relative min-h-0 flex-1">
              <div className="h-full" inert={!!report}>{chat}</div>
              {report && <div className="absolute inset-0 z-20 bg-background">{report}</div>}
            </div>
          ) : (
            <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
              <ResizablePanel id="chat" minSize="25%" className="min-w-0">{chat}</ResizablePanel>
              {report && <><ResizableHandle withHandle aria-label="채팅과 보고서의 너비 조절" /><ResizablePanel id="report" defaultSize="60%" minSize="30%" className="min-w-0">{report}</ResizablePanel></>}
            </ResizablePanelGroup>
          )}
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
