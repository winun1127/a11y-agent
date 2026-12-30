"use client";

import { useEffect, useRef } from "react";
import type { AuditEvent, Stage } from "@/lib/types";

export type LogLine = Extract<AuditEvent, { type: "log" }>;
export type StageState = { state: "start" | "done"; note?: string };

const STAGES: [Stage, string, string][] = [
  ["open", "페이지 열기", "코드"],
  ["collect", "요소를 고르고 재기", "코드"],
  ["judge", "보고 판단하기", "Agent"],
  ["operate", "눌러 보기", "코드, Agent"],
  ["write", "수정 코드 쓰기", "Agent"],
  ["verify", "적용해 다시 검사하기", "코드, Agent"],
];

export function Logs({ lines }: { lines: LogLine[] }) {
  return (
    <ul className="logs">
      {lines.map((l, i) => (
        <li key={i} className={l.tone}>
          <span className={`who ${l.by}`}>{l.by === "code" ? "코드" : "Agent"}</span>
          <span><b>{l.text}</b>{l.detail && <span className="detail">{l.detail}</span>}</span>
        </li>
      ))}
    </ul>
  );
}

export function Progress({ stages, logs, stopped, all }: { stages: Partial<Record<Stage, StageState>>; logs: LogLine[]; stopped?: boolean; all?: boolean }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { const box = end.current?.parentElement; if (box) box.scrollTop = box.scrollHeight; }, [logs.length]);
  const now = STAGES.findLast(([s]) => stages[s]);
  return (
    <>
      {!all && <p className="sr" role="status">{now && !stopped ? `${now[1]} ${stages[now[0]]!.state === "done" ? "끝남" : "시작"}` : ""}</p>}
      <ol className="stages">
        {STAGES.map(([id, name, who]) => {
          const s = all ? { state: "done" as const, note: undefined } : stages[id];
          const lines = logs.filter((l) => l.stage === id);
          const open = all || (id === now?.[0] && s?.state === "start");
          return (
            <li key={id} className={s ? (s.state === "done" ? "done" : stopped ? "halt" : "busy") : "wait"}>
              <p className="stage-name">{name}<span>{s?.note ?? who}</span></p>
              {open && lines.length > 0 && <div className={all ? undefined : "logbox"} tabIndex={all ? undefined : 0} role={all ? undefined : "group"} aria-label={all ? undefined : `${name} 기록`}><Logs lines={lines} />{!all && <div ref={end} />}</div>}
            </li>
          );
        })}
      </ol>
    </>
  );
}
