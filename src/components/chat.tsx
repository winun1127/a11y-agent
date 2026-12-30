"use client";

import { useEffect, useRef, useState } from "react";
import type { ChatEvent, ChatInput } from "@/agent/chat";
import { readStream } from "@/lib/read-stream";
import type { Report } from "@/lib/types";
import type { Target } from "./demo";

type Msg = { role: "user" | "assistant"; text: string; tools: { name: string; detail: string }[]; error?: boolean };

/** 답 속의 코드 블록과 `코드`만 꾸밉니다. HTML은 글자로만 보여 줍니다. */
function Rich({ text }: { text: string }) {
  return text.split(/```\w*\n?([\s\S]*?)(?:```|$)/g).map((part, i) => i % 2
    ? <pre key={i} tabIndex={0}><code>{part.trim()}</code></pre>
    : part.split(/\n{2,}/).filter((p) => p.trim()).map((p, j) => <p key={`${i}-${j}`}>{p.replace(/\*\*/g, "").split(/`([^`]+)`/g).map((s, k) => (k % 2 ? <code key={k}>{s}</code> : s))}</p>));
}

export function Chat({ report: r, target, draft, setDraft }: { report: Report; target: Target; draft: string; setDraft: (s: string) => void }) {
  const [list, setList] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  const alt = r.findings.find((f) => f.reason === "describes-look") ?? r.findings.find((f) => f.check === "image-alt");
  const low = r.findings.find((f) => f.check === "contrast");
  const ideas = [r.findings[0] && "무엇부터 고치면 좋을까요?", alt && (alt.reason === "describes-look" ? `${alt.id}번 alt를 “찾기”로 바꾸면 통과하나요?` : `${alt.id}번 대체 텍스트를 더 짧게 써도 통과하나요?`), low && `${low.id}번 글자색을 #888888로 하면 되나요?`].filter(Boolean) as string[];

  const send = async (text: string) => {
    if (!text.trim() || busy) return;
    const history: Msg[] = [...list.filter((m) => !m.error), { role: "user", text: text.trim(), tools: [] }];
    setList([...history, { role: "assistant", text: "", tools: [] }]);
    setDraft("");
    setBusy(true);
    const patch = (f: (m: Msg) => Msg) => setList((l) => [...l.slice(0, -1), f(l.at(-1)!)]);
    const mine = (stop.current = new AbortController());
    const body: ChatInput = {
      target,
      findings: r.findings.slice(0, 60).map((f) => ({ id: f.id, check: f.check, title: f.title.slice(0, 400), evidence: f.evidence.slice(0, 800), howToFix: f.howToFix.slice(0, 800), html: f.html.slice(0, 2500), selector: f.places[0].selector.slice(0, 600), fix: JSON.stringify(f.fix).slice(0, 3000), verification: f.verification.how.slice(0, 600), count: f.places.length })),
      messages: history.slice(-11).filter((m) => m.text).map(({ role, text: t }) => ({ role, text: t.slice(0, 4000) })),
    };
    try {
      for await (const e of readStream<ChatEvent>("/api/chat", body, mine.signal)) {
        if (e.type === "text") patch((m) => ({ ...m, text: m.text + e.text }));
        else if (e.type === "tool") patch((m) => ({ ...m, tools: [...m.tools, { name: e.name, detail: e.detail }] }));
        else if (e.type === "error") throw new Error(e.message);
      }
    } catch (e) {
      if (!mine.signal.aborted) patch((m) => ({ ...m, error: true, text: e instanceof TypeError ? "서버에 연결하지 못했습니다" : (e as Error).message }));
    }
    setBusy(false);
  };

  return (
    <section className="chat" aria-labelledby="chat-h">
      <h2 id="chat-h">보고서에 대해 물어보세요</h2>
      <p className="lede">다른 수정 방법을 제안하면 Agent가 실제 페이지에 적용해 보고 통과하는지 알려 줍니다.</p>
      <div className="talk" role="log" aria-busy={busy}>
        {list.map((m, i) => (
          <div key={i} className={`msg ${m.role} ${m.error ? "bad" : ""}`}>
            {m.role === "assistant" && m.tools.map((t, j) => <p key={j} className="tool"><b>{t.name}</b> {t.detail}</p>)}
            {m.text ? <Rich text={m.text} /> : <p className="wait-text">{m.tools.length ? "확인하고 있습니다" : "생각하고 있습니다"}</p>}
          </div>
        ))}
      </div>
      {!list.length && ideas.length > 0 && <div className="ideas">{ideas.map((t) => <button key={t} type="button" onClick={() => send(t)}>{t}</button>)}</div>}
      <form onSubmit={(e) => { e.preventDefault(); send(draft); }}>
        <label htmlFor="chat-input" className="sr">질문</label>
        <input id="chat-input" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1000} placeholder="예: 3번을 다른 방법으로 고칠 수 있나요?" autoComplete="off" />
        <button className="cta" type="submit" disabled={busy || !draft.trim()}>보내기</button>
      </form>
    </section>
  );
}
