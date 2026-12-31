"use client";

import { nanoid } from "nanoid";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatEvent, ChatInput } from "@/agent/chat";
import { newRun, reduce, saved, type AuditTurn, type Conversation, type Run, type Turn } from "@/lib/conversation";
import { readTarget, type Target } from "@/lib/intent";
import { readStream } from "@/lib/read-stream";
import { SAMPLES, type AuditEvent, type Quota } from "@/lib/types";

const EXAMPLE = "example";
const words = (e: unknown) => (e instanceof TypeError ? "서버에 연결하지 못했습니다" : (e as Error).message);
const audits = (turns: Turn[]) => turns.filter((t): t is AuditTurn => t.role === "assistant" && t.kind === "audit");
const nameOf = (t: Target) => ("sample" in t ? SAMPLES[t.sample].name : t.url.replace(/^https?:\/\//, "").replace(/\/$/, ""));

/** 대화의 상태와 서버 호출. 말 속에 진단할 페이지가 있으면 진단을, 아니면 후속 대화를 시작합니다. 다른 대화를 열어도 하던 일은 이어집니다. */
export function useAgent() {
  const [list, setList] = useState<Conversation[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [quota, setQuota] = useState<Quota | null>(null);
  const jobs = useRef(new Map<string, AbortController>());
  const latest = useRef(list);

  const update = useCallback((f: (l: Conversation[]) => Conversation[]) => { latest.current = f(latest.current); setList(latest.current); }, []);
  const refresh = useCallback(() => { fetch("/api/quota").then((r) => r.json()).then(setQuota, () => {}); }, []);
  useEffect(() => {
    refresh();
    saved.all().then((old) => update((l) => [...l, ...old.filter((c) => !l.some((x) => x.id === c.id))]));
    const all = jobs.current;
    return () => all.forEach((j) => j.abort());
  }, [refresh, update]);

  const patch = useCallback((id: string, turn: string, f: (t: Turn) => Turn) => update((l) => l.map((c) => (c.id === id ? { ...c, turns: c.turns.map((t) => (t.id === turn ? f(t) : t)) } : c))), [update]);

  const audit = async (id: string, turn: string, target: Target, signal: AbortSignal) => {
    const set = (f: (r: Run) => Run) => patch(id, turn, (t) => (t.role === "assistant" && t.kind === "audit" ? { ...t, run: f(t.run) } : t));
    try {
      let ended = false;
      for await (const e of readStream<AuditEvent>("/api/audit", target, signal)) {
        ended ||= e.type === "report" || e.type === "error";
        // 규칙마다 표시하는 상자가 눈에 보일 만큼은 머물게 합니다.
        if (e.type === "targets") await new Promise((r) => setTimeout(r, 180));
        if (signal.aborted) break;
        set((r) => reduce(r, e));
      }
      if (!ended && !signal.aborted) throw new Error("진단이 끝나기 전에 연결이 끊어졌습니다. 다시 시도해 주세요");
    } catch (e) {
      if (!signal.aborted) set((r) => ({ ...r, error: words(e) }));
    }
    if (signal.aborted) set((r) => (r.report ? r : { ...r, error: "진단을 멈췄습니다" }));
    refresh();
  };

  const talk = async (id: string, turn: string, history: Turn[], about: AuditTurn | undefined, signal: AbortSignal) => {
    const set = (f: (t: Extract<Turn, { kind: "text" }>) => Turn) => patch(id, turn, (t) => (t.role === "assistant" && t.kind === "text" ? f(t) : t));
    const since = about ? history.slice(history.indexOf(about) + 1) : history;
    const body: ChatInput = {
      target: about?.run.target ?? null,
      findings: (about?.run.report?.findings ?? []).slice(0, 60).map((f) => ({ id: f.id, check: f.check, title: f.title.slice(0, 400), evidence: f.evidence.slice(0, 800), howToFix: f.howToFix.slice(0, 800), html: f.html.slice(0, 2500), selector: f.places[0].selector.slice(0, 600), fix: JSON.stringify(f.fix).slice(0, 3000), verification: f.verification.how.slice(0, 600), count: f.places.length })),
      messages: since.flatMap((t): ChatInput["messages"] => (t.role === "user" ? [{ role: "user", text: t.text.slice(0, 4000) }] : t.kind === "text" && t.text && !t.error ? [{ role: "assistant", text: t.text.slice(0, 4000) }] : [])).slice(-11),
    };
    try {
      for await (const e of readStream<ChatEvent>("/api/chat", body, signal)) {
        if (e.type === "text") set((t) => ({ ...t, text: t.text + e.text }));
        else if (e.type === "tool") set((t) => ({ ...t, tools: [...t.tools, { id: e.id, name: e.name, input: e.input }] }));
        else if (e.type === "tool-result") set((t) => ({ ...t, tools: t.tools.map((x) => (x.id === e.id ? { ...x, output: e.output, failed: e.failed } : x)) }));
        else if (e.type === "error") throw new Error(e.message);
      }
    } catch (e) {
      set((t) => ({ ...t, error: signal.aborted ? "답변을 멈췄습니다" : words(e) }));
    }
    set((t) => ({ ...t, done: true, tools: t.tools.map((x) => (x.output === undefined ? { ...x, output: "끝나기 전에 멈췄습니다", failed: true } : x)) }));
  };

  /** 보낸 말을 처리합니다. 진단을 시작했으면 그 차례의 id를 돌려줍니다. */
  const send = (text: string, about?: string): string | null => {
    const said = text.trim();
    const now = latest.current.find((c) => c.id === active);
    if (!said || (now && jobs.current.has(now.id))) return null;
    const turns = now?.turns ?? [];
    const target = readTarget(said, audits(turns).at(-1)?.run.target ?? null);
    const id = now?.id ?? nanoid();
    const reply: Turn = target ? { id: nanoid(), role: "assistant", kind: "audit", run: newRun(target) } : { id: nanoid(), role: "assistant", kind: "text", text: "", tools: [], done: false };
    const history: Turn[] = [...turns, { id: nanoid(), role: "user", text: said }];
    const next: Conversation = { id, title: now?.title ?? (target ? `${nameOf(target)} 진단` : said).slice(0, 40), at: Date.now(), turns: [...history, reply] };
    update((l) => [next, ...l.filter((c) => c.id !== id)]);
    setActive(id);

    const job = new AbortController();
    jobs.current.set(id, job);
    setBusy(new Set(jobs.current.keys()));
    const reports = audits(turns).filter((t) => t.run.report);
    (target ? audit(id, reply.id, target, job.signal) : talk(id, reply.id, history, reports.find((t) => t.id === about) ?? reports.at(-1), job.signal)).finally(() => {
      jobs.current.delete(id);
      setBusy(new Set(jobs.current.keys()));
      const done = latest.current.find((c) => c.id === id);
      if (done) saved.put(done);
    });
    return target ? reply.id : null;
  };

  /** 미리 진단해 둔 기록. 기다리거나 한도를 쓰지 않고 보고서를 볼 수 있습니다. */
  const openExample = async (): Promise<string | null> => {
    const old = latest.current.find((c) => c.id === EXAMPLE);
    if (old) { setActive(EXAMPLE); return audits(old.turns)[0].id; }
    const target: Target = { sample: "acme-shop" };
    let run: Run;
    try {
      const res = await fetch("/examples/acme-shop.json");
      if (!res.ok) throw new Error();
      run = ((await res.json()) as AuditEvent[]).reduce(reduce, newRun(target));
      run.notice = `${new Date(run.report!.startedAt).toLocaleDateString("ko-KR", { dateStyle: "long", timeZone: "Asia/Seoul" })}에 이 데모로 진단해 저장한 결과입니다. 이어서 질문할 수 있습니다.`;
    } catch {
      run = { ...newRun(target), error: "저장된 결과를 불러오지 못했습니다" };
    }
    const turn: Turn = { id: "example-audit", role: "assistant", kind: "audit", run };
    update((l) => [{ id: EXAMPLE, title: "ACME 마켓 진단 (저장된 결과)", at: Date.now(), turns: [{ id: "example-ask", role: "user", text: "ACME 마켓 접근성 진단해줘" }, turn] }, ...l.filter((c) => c.id !== EXAMPLE)]);
    setActive(EXAMPLE);
    return run.report ? turn.id : null;
  };

  const remove = (id: string) => {
    jobs.current.get(id)?.abort();
    update((l) => l.filter((c) => c.id !== id));
    saved.remove(id);
    if (active === id) setActive(null);
  };

  return { list, active, setActive, busy, quota, send, openExample, remove, stop: () => active && jobs.current.get(active)?.abort(), conversation: list.find((c) => c.id === active) ?? null };
}
