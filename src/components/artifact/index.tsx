"use client";

import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon, MessageCircleQuestionIcon, ShieldCheckIcon } from "lucide-react";
import { useState } from "react";
import { Artifact, ArtifactActions, ArtifactClose, ArtifactContent, ArtifactDescription, ArtifactHeader, ArtifactTitle } from "@/components/ai-elements/artifact";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Run } from "@/lib/conversation";
import { fixText, toEarl, toMarkdown } from "@/lib/export";
import { SEVERITY, type CheckInfo, type Finding, type Report, type Severity } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Screen } from "./screen";

const save = (name: string, type: string, body: string) => {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([body], { type })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const WHO: Record<string, string> = { 키보드: "키보드만 쓰는 사용자", 손떨림: "손이 떨리는 사용자", 터치: "손가락으로 누르는 사용자", 인지: "인지 장애가 있는 사용자", 색각: "색을 구분하기 어려운 사용자" };
const TONE: Record<Severity, string> = { critical: "border-red-200 bg-red-50 text-red-800", serious: "border-amber-200 bg-amber-50 text-amber-900", moderate: "border-border bg-muted text-foreground" };

export function ReportArtifact({ run, onClose, onAsk }: { run: Run; onClose: () => void; onAsk?: (text: string) => void }) {
  const r = run.report;
  const address = (r?.url ?? ("sample" in run.target ? `acme.example/${run.target.sample}` : run.target.url)).replace(/^https?:\/\//, "");
  return (
    <Artifact className="h-full rounded-none border-0 shadow-none">
      <ArtifactHeader className="gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <ShieldCheckIcon className="size-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0"><ArtifactTitle>{r ? "접근성 진단 보고서" : "진단하는 화면"}</ArtifactTitle><ArtifactDescription className="truncate text-xs">{address}</ArtifactDescription></div>
        </div>
        <ArtifactActions>
          {r && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button size="sm" variant="outline"><DownloadIcon />내려받기</Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onSelect={() => save("accessibility-report.md", "text/markdown", toMarkdown(r))}>Markdown</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => save("accessibility-report.earl.json", "application/ld+json", JSON.stringify(toEarl(r), null, 2))}>EARL (W3C 표준 형식)</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <ArtifactClose onClick={onClose} aria-label="보고서 닫기" />
        </ArtifactActions>
      </ArtifactHeader>
      <ArtifactContent className="overflow-hidden p-0">
        {r ? <ReportView r={r} run={run} onAsk={onAsk} /> : <Screen shot={run.shot} scan={run.scan} className="h-full" />}
      </ArtifactContent>
    </Artifact>
  );
}

function ReportView({ r, run, onAsk }: { r: Report; run: Run; onAsk?: (text: string) => void }) {
  const [at, setAt] = useState(0);
  const f = r.findings[at] as Finding | undefined;
  const pick = (id: string) => setAt(r.findings.findIndex((x) => x.id === id));
  return (
    <Tabs defaultValue={f ? "issues" : "checks"} className="@container h-full gap-0">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-4 py-2">
        <TabsList><TabsTrigger value="issues" className="px-3">문제 {r.findings.length}</TabsTrigger><TabsTrigger value="checks" className="px-3">항목별 결과</TabsTrigger></TabsList>
      </div>
      <TabsContent value="issues" className="flex min-h-0 flex-col">
        {f ? (
          <>
            <div className="flex shrink-0 items-center gap-2 border-b px-4 py-2">
              <Button size="icon-sm" variant="outline" aria-label="이전 문제" disabled={!at} onClick={() => setAt(at - 1)}><ChevronLeftIcon /></Button>
              <Select value={f.id} onValueChange={pick}>
                <SelectTrigger size="sm" aria-label="문제 고르기" className="min-w-0 flex-1 *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate"><SelectValue /></SelectTrigger>
                <SelectContent position="popper" className="max-h-96 max-w-(--radix-select-trigger-width)">{r.findings.map((x) => <SelectItem key={x.id} value={x.id}><span className="mr-1 font-medium tabular-nums">{x.id}.</span>{x.title}</SelectItem>)}</SelectContent>
              </Select>
              <span className="text-sm tabular-nums text-muted-foreground" aria-live="polite">{at + 1} / {r.findings.length}</span>
              <Button size="icon-sm" variant="outline" aria-label="다음 문제" disabled={at === r.findings.length - 1} onClick={() => setAt(at + 1)}><ChevronRightIcon /></Button>
            </div>
            <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,2fr)_minmax(0,3fr)] @4xl:grid-cols-2 @4xl:grid-rows-1">
              <Screen shot={run.shot} findings={r.findings} current={f} onPick={pick} className="border-b @4xl:order-1 @4xl:border-b-0 @4xl:border-l" />
              <Issue key={f.id} f={f} c={r.checks.find((c) => c.id === f.check)!} onAsk={onAsk} />
            </div>
          </>
        ) : <><p className="p-4 text-muted-foreground">코드와 Agent가 확인한 범위에서는 실패가 없습니다.</p><Screen shot={run.shot} className="min-h-0 flex-1 border-t" /></>}
      </TabsContent>
      <TabsContent value="checks" className="min-h-0 overflow-y-auto p-4"><Checks r={r} /></TabsContent>
    </Tabs>
  );
}

const Code = ({ title, code, className }: { title: string; code: string; className: string }) => (
  <figure><figcaption className="mb-1.5 text-muted-foreground">{title}</figcaption><pre tabIndex={0} className={cn("max-h-64 overflow-auto rounded-md border p-3 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", className)}><code>{code}</code></pre></figure>
);

function Issue({ f, c, onAsk }: { f: Finding; c: CheckInfo; onAsk?: (text: string) => void }) {
  const code = fixText(f);
  const v = f.verification;
  return (
    <article className="space-y-4 overflow-y-auto p-4 leading-relaxed">
      <header className="space-y-2">
        <div className="flex flex-wrap gap-1.5">
          <Badge variant="outline" className={TONE[f.severity]}>{SEVERITY[f.severity]}</Badge>
          <Badge variant="secondary">{c.title}</Badge>
          <Badge variant="outline">{f.by === "code" ? "코드" : "Agent"} 판정</Badge>
          {f.places.length > 1 && <Badge variant="outline">{f.places.length}곳</Badge>}
        </div>
        <h2 className="text-base font-semibold">{f.title}</h2>
        <p>{f.barrier}</p>
      </header>
      <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 [&>dt]:text-muted-foreground">
        <dt>근거</dt><dd>{f.evidence}</dd>
        <dt>막히는 사람</dt><dd>{c.affects.map((a) => WHO[a] ?? `${a} 사용자`).join(", ")}</dd>
        <dt>고치는 법</dt><dd>{f.howToFix}</dd>
        <dt>기준</dt><dd><a className="underline underline-offset-4" href={c.understanding} target="_blank" rel="noreferrer">WCAG {c.wcag} ({c.level})<span className="sr-only"> 새 창</span></a>{c.kwcag && `, KWCAG ${c.kwcag}`}</dd>
      </dl>
      <Code title="지금 코드" code={f.html} className="border-red-200 bg-red-50" />
      {code && <Code title="고친 코드" code={code} className="border-green-200 bg-green-50" />}
      <p className="rounded-md border p-3"><b className={cn("font-medium", v.state === "verified" ? "text-green-800" : v.state === "failed" ? "text-destructive" : "text-amber-800")}>{v.state === "verified" ? "다시 검사해 통과" : v.state === "failed" ? "다시 검사했지만 실패" : "자동으로 확인하지 못함"}</b> {v.how}</p>
      {onAsk && <Button variant="outline" size="sm" onClick={() => onAsk(`${f.id}번은 왜 문제인가요?`)}><MessageCircleQuestionIcon />이 문제에 대해 물어보기</Button>}
    </article>
  );
}

function Checks({ r }: { r: Report }) {
  return (
    <div className="space-y-6">
      <table className="w-full tabular-nums [&_td]:w-18 [&_td]:border-b [&_td]:py-2 [&_td]:text-right [&_th]:border-b [&_th]:py-2 [&_th]:text-left [&_th]:font-normal">
        <caption className="pb-3 text-left text-muted-foreground">WCAG 2.2 A, AA 가운데 {r.checks.length}개 항목을 확인했습니다. 코드가 {r.counts.codeDecided}개, Agent가 {r.counts.agentDecided}개를 판정했고 {r.seconds}초 걸렸습니다.{r.model && ` 모델은 ${r.model.split("/").pop()}, 토큰은 ${r.tokens.toLocaleString("ko-KR")}개를 썼습니다.`}</caption>
        <thead className="text-muted-foreground"><tr><th scope="col">항목</th>{["실패", "확인 필요", "통과"].map((t) => <th key={t} scope="col" className="text-right!">{t}</th>)}</tr></thead>
        {["인식", "조작", "이해", "견고함"].filter((p) => r.checks.some((c) => c.principle === p)).map((p) => (
          <tbody key={p}>
            <tr><th scope="rowgroup" colSpan={4} className="pt-5! font-semibold!">{p}</th></tr>
            {r.checks.filter((c) => c.principle === p).map((c) => {
              const x = r.results.find((y) => y.check === c.id)!;
              return <tr key={c.id}><th scope="row">{c.title} <span className="text-muted-foreground">{c.wcag}</span></th><td className={cn(x.fail && "font-semibold text-destructive")}>{x.fail}</td><td className={cn(x.cantTell && "font-semibold text-amber-800")}>{x.cantTell}</td><td>{x.pass}</td></tr>;
            })}
          </tbody>
        ))}
      </table>
      {r.review.length > 0 && (
        <section><h2 className="mb-2 font-semibold">사람이 확인해야 하는 것</h2>
          <ul className="divide-y">{r.review.map((v, i) => <li key={i} className="py-2"><b className="font-medium">{r.checks.find((c) => c.id === v.check)!.title}</b> {v.note}<span className="block text-muted-foreground">{v.places.slice(0, 4).map((p) => `“${p.label}”`).join(", ")}{v.places.length > 4 && ` 외 ${v.places.length - 4}곳`}</span></li>)}</ul></section>
      )}
      <p className="text-muted-foreground">자동 진단은 접근성 전체를 보증하지 않습니다. 영상 자막이나 오류 안내처럼 여기 없는 항목은 따로 확인해야 합니다.</p>
    </div>
  );
}
