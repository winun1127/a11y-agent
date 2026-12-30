"use client";

import { useRef, useState, type RefObject } from "react";
import { fixText, toEarl, toMarkdown } from "@/lib/export";
import { SEVERITY, type CheckInfo, type Finding, type Report, type Severity } from "@/lib/types";
import { Chat } from "./chat";
import type { Shot, Target } from "./demo";
import { Progress, type LogLine } from "./progress";
import { Screen } from "./screen";

const save = (name: string, type: string, body: string) => {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([body], { type })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const WHO: Record<string, string> = { 키보드: "키보드만 쓰는 사용자", 손떨림: "손이 떨리는 사용자", 터치: "손가락으로 누르는 사용자", 인지: "인지 장애가 있는 사용자", 색각: "색을 구분하기 어려운 사용자" };
const TABS = ["문제", "항목별 결과", "진단 과정"] as const;

export function ReportView({ report: r, shot, logs, target, notice, heading, onReset, onStart }: { report: Report; shot: Shot; logs: LogLine[]; target: Target; notice: string | null; heading: RefObject<HTMLHeadingElement | null>; onReset: () => void; onStart: (t: Target) => void }) {
  const [tab, setTab] = useState(0);
  const [current, setCurrent] = useState<string | null>(r.findings[0]?.id ?? null);
  const [draft, setDraft] = useState("");
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const check = (id: string) => r.checks.find((c) => c.id === id)!;
  const count = (s: Severity) => r.findings.filter((f) => f.severity === s).length;
  const verified = r.findings.filter((f) => f.verification.state === "verified").length;
  const open = r.review.reduce((n, v) => n + v.places.length, 0);

  const pick = (id: string) => {
    setTab(0);
    setCurrent(id);
    requestAnimationFrame(() => { const el = document.getElementById(`f${id}`); el?.scrollIntoView({ block: "nearest" }); el?.querySelector("button")?.focus({ preventScroll: true }); });
  };
  const move = (e: React.KeyboardEvent) => {
    const to = { ArrowRight: (tab + 1) % 3, ArrowLeft: (tab + 2) % 3, Home: 0, End: 2 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setTab(to);
    tabs.current[to]?.focus();
  };

  return (
    <div className="wrap report">
      <div className="sum">
        <div>
          <h1 className="h-run" tabIndex={-1} ref={heading}>{r.findings.length ? `문제 ${r.findings.length}건을 찾았습니다` : open ? "확정된 문제는 없습니다" : "문제를 찾지 못했습니다"}</h1>
          <p className="lede">
            {r.findings.length > 0 && <>{(["critical", "serious", "moderate"] as const).filter(count).map((s) => `${SEVERITY[s]} ${count(s)}건`).join(", ")}입니다. {verified > 0 && `수정 코드 ${verified}건은 페이지에 적용해 다시 검사했고 통과했습니다. `}</>}
            {open > 0 && `${open}곳은 사람이 확인해야 합니다.`}
          </p>
          {notice && <p className="notice">{notice}</p>}
        </div>
        <div className="acts">
          <button className="cta" type="button" onClick={onReset}>다른 페이지 진단</button>
          <button className="plain" type="button" onClick={() => save("accessibility-report.md", "text/markdown", toMarkdown(r))}>Markdown 받기</button>
          <button className="plain" type="button" onClick={() => save("accessibility-report.earl.json", "application/ld+json", JSON.stringify(toEarl(r), null, 2))}>EARL 받기</button>
        </div>
      </div>

      <div className="cols">
        <div className="main-col">
          <div role="tablist" aria-label="보고서" className="tabs" onKeyDown={move}>
            {TABS.map((t, i) => <button key={t} ref={(el) => { tabs.current[i] = el; }} role="tab" type="button" id={`tab${i}`} aria-controls={`panel${i}`} aria-selected={i === tab} tabIndex={i === tab ? 0 : -1} onClick={() => setTab(i)}>{t}</button>)}
          </div>

          <div role="tabpanel" id="panel0" aria-labelledby="tab0" hidden={tab !== 0}>
            {r.findings.length > 0 ? (
              <ol className="findings">
                {r.findings.map((f) => <Item key={f.id} f={f} c={check(f.check)} open={f.id === current} onToggle={() => setCurrent(f.id === current ? null : f.id)} onAsk={r.usedAgent ? () => { setDraft(`${f.id}번은 왜 문제인가요?`); document.getElementById("chat-input")?.focus(); } : undefined} />)}
              </ol>
            ) : <p className="empty">코드와 Agent가 확인한 범위에서는 실패가 없습니다. 항목별 결과에서 무엇을 확인했는지 볼 수 있습니다.</p>}
            {"sample" in target && <p className="other">{target.sample === "acme-shop" ? "문제를 모두 고친 판에서는 결과가 어떻게 달라질까요?" : "문제를 심어 둔 판도 진단해 보세요."} <button className="link" type="button" onClick={() => onStart({ sample: target.sample === "acme-shop" ? "acme-shop-fixed" : "acme-shop" })}>{target.sample === "acme-shop" ? "개선판 진단하기" : "문제판 진단하기"}</button></p>}
          </div>

          <div role="tabpanel" id="panel1" aria-labelledby="tab1" hidden={tab !== 1}>
            <Results r={r} />
          </div>
          <div role="tabpanel" id="panel2" aria-labelledby="tab2" hidden={tab !== 2}>
            <p className="meta">{r.seconds}초 걸렸습니다. 코드가 {r.counts.codeDecided}개, Agent가 {r.counts.agentDecided}개를 판정했습니다.{r.model && ` 모델은 ${r.model.split("/").pop()}, 토큰은 ${r.tokens.toLocaleString("ko-KR")}개를 썼습니다.`}</p>
            <Progress stages={{}} logs={logs} all />
          </div>
        </div>
        <Screen shot={shot} address={r.url} findings={r.findings} current={current} onPick={pick} />
      </div>
      {r.usedAgent && <Chat report={r} target={target} draft={draft} setDraft={setDraft} />}
    </div>
  );
}

function Item({ f, c, open, onToggle, onAsk }: { f: Finding; c: CheckInfo; open: boolean; onToggle: () => void; onAsk?: () => void }) {
  const code = fixText(f);
  return (
    <li id={`f${f.id}`} className={open ? "on" : ""}>
      <h2>
        <button type="button" aria-expanded={open} aria-controls={`d${f.id}`} onClick={onToggle}>
          <span className="no" aria-hidden="true">{f.id}</span>
          <span className="t">{f.title}<span className="under"><span className={`sev ${f.severity}`}>{SEVERITY[f.severity]}</span>{c.title}{f.places.length > 1 && ` · ${f.places.length}곳`}{f.verification.state === "verified" && <span className="ok">수정 확인됨</span>}</span></span>
        </button>
      </h2>
      <div id={`d${f.id}`} hidden={!open} className="detail-body">
        <p>{f.barrier}</p>
        <dl>
          <div><dt>근거</dt><dd>{f.evidence} <span className={`who ${f.by}`}>{f.by === "code" ? "코드" : "Agent"} 판정</span></dd></div>
          <div><dt>막히는 사람</dt><dd>{c.affects.map((a) => WHO[a] ?? `${a} 사용자`).join(", ")}</dd></div>
          <div><dt>고치는 법</dt><dd>{f.howToFix}</dd></div>
          <div><dt>기준</dt><dd><a href={c.understanding} target="_blank" rel="noreferrer">WCAG {c.wcag} ({c.level})<span className="sr"> 새 창</span></a>{c.kwcag && `, KWCAG ${c.kwcag}`}</dd></div>
        </dl>
        <figure className="code before"><figcaption>지금 코드</figcaption><pre tabIndex={0}><code>{f.html}</code></pre></figure>
        {code && <figure className="code after"><figcaption>고친 코드</figcaption><pre tabIndex={0}><code>{code}</code></pre></figure>}
        <p className={`verify ${f.verification.state}`}><b>{f.verification.state === "verified" ? "다시 검사해 통과" : f.verification.state === "failed" ? "다시 검사했지만 실패" : "자동으로 확인하지 못함"}</b> {f.verification.how}</p>
        {onAsk && <button className="link" type="button" onClick={onAsk}>이 문제에 대해 물어보기</button>}
      </div>
    </li>
  );
}

function Results({ r }: { r: Report }) {
  return (
    <>
      <table className="results">
        <caption>WCAG 2.2 A, AA 가운데 {r.checks.length}개 항목을 확인했습니다.</caption>
        <thead><tr><th scope="col">항목</th><th scope="col">실패</th><th scope="col">확인 필요</th><th scope="col">통과</th></tr></thead>
        {["인식", "조작", "이해", "견고함"].map((p) => (
          <tbody key={p}>
            <tr><th scope="rowgroup" colSpan={4}>{p}</th></tr>
            {r.checks.filter((c) => c.principle === p).map((c) => {
              const x = r.results.find((y) => y.check === c.id)!;
              return <tr key={c.id}><th scope="row">{c.title} <span>{c.wcag}</span></th><td className={x.fail ? "bad" : ""}>{x.fail}</td><td className={x.cantTell ? "open" : ""}>{x.cantTell}</td><td>{x.pass}</td></tr>;
            })}
          </tbody>
        ))}
      </table>
      {r.review.length > 0 && <>
        <h2 className="h-sub">사람이 확인해야 하는 것</h2>
        <ul className="review">{r.review.map((v, i) => <li key={i}><b>{r.checks.find((c) => c.id === v.check)!.title}</b> {v.note} <span>{v.places.slice(0, 4).map((p) => `“${p.label}”`).join(", ")}{v.places.length > 4 && ` 외 ${v.places.length - 4}곳`}</span></li>)}</ul>
      </>}
      <p className="meta">자동 진단은 접근성 전체를 보증하지 않습니다. 영상 자막이나 오류 안내처럼 여기 없는 항목은 따로 확인해야 합니다.</p>
    </>
  );
}
