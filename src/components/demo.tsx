"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { readStream } from "@/lib/read-stream";
import type { AuditEvent, Quota, Rect, Report, SampleId, Stage } from "@/lib/types";
import { Progress, type LogLine, type StageState } from "./progress";
import { ReportView } from "./report";
import { Screen } from "./screen";
import { Start } from "./start";

export type Target = { sample: SampleId } | { url: string };
export type Shot = { src: string; width: number; height: number };
type Run = { target: Target; shot: Shot | null; stages: Partial<Record<Stage, StageState>>; logs: LogLine[]; scan: { check: string; rects: Rect[] } | null; notice: string | null; error: string | null; report: Report | null };

const fresh = (target: Target): Run => ({ target, shot: null, stages: {}, logs: [], scan: null, notice: null, error: null, report: null });

function reduce(r: Run, e: AuditEvent): Run {
  switch (e.type) {
    case "stage": return { ...r, stages: { ...r.stages, [e.stage]: { state: e.state, note: e.note } }, scan: e.stage === "collect" && e.state === "done" ? null : r.scan };
    case "shot": return { ...r, shot: e };
    case "targets": return { ...r, scan: e };
    case "log": return { ...r, logs: [...r.logs, e] };
    case "notice": return { ...r, notice: e.text };
    case "error": return { ...r, error: e.message };
    case "report": return { ...r, report: e.report };
  }
}

export function Demo() {
  const [run, setRun] = useState<Run | null>(null);
  const [quota, setQuota] = useState<Quota | null>(null);
  const stop = useRef<AbortController | null>(null);
  const top = useRef<HTMLHeadingElement>(null);

  const refresh = useCallback(() => { fetch("/api/quota").then((r) => r.json()).then(setQuota, () => {}); }, []);
  useEffect(refresh, [refresh]);
  useEffect(() => { if (run) { top.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); } }, [run?.target, !!run?.report]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async (target: Target) => {
    stop.current?.abort();
    const mine = (stop.current = new AbortController());
    setRun(fresh(target));
    try {
      let ended = false;
      for await (const e of readStream<AuditEvent>("/api/audit", target, mine.signal)) {
        ended ||= e.type === "report" || e.type === "error";
        // 규칙 이름과 상자가 눈에 보일 만큼은 머물게 합니다.
        if (e.type === "targets") await new Promise((r) => setTimeout(r, 180));
        if (mine.signal.aborted) return;
        setRun((r) => r && reduce(r, e));
      }
      if (!ended) throw new Error("진단이 끝나기 전에 연결이 끊어졌습니다. 다시 시도해 주세요");
    } catch (e) {
      if (!mine.signal.aborted) setRun((r) => r && { ...r, error: e instanceof TypeError ? "서버에 연결하지 못했습니다" : (e as Error).message });
    }
    refresh();
  };
  /** 미리 진단해 둔 기록. 기다리거나 한도를 쓰지 않고 보고서를 볼 수 있습니다. */
  const showSaved = async () => {
    const target: Target = { sample: "acme-shop" };
    try {
      const res = await fetch("/examples/acme-shop.json");
      if (!res.ok) throw new Error();
      const events = (await res.json()) as AuditEvent[];
      const r = events.reduce(reduce, fresh(target));
      setRun({ ...r, notice: `${new Date(r.report!.startedAt).toLocaleDateString("ko-KR", { dateStyle: "long", timeZone: "Asia/Seoul" })}에 이 데모로 진단해 저장한 결과입니다.` });
    } catch {
      setRun({ ...fresh(target), error: "저장된 결과를 불러오지 못했습니다" });
    }
  };
  const reset = () => { stop.current?.abort(); setRun(null); };

  if (!run) return <Start quota={quota} onStart={start} onSaved={showSaved} />;
  if (run.report && run.shot) return <ReportView key={run.report.startedAt} report={run.report} shot={run.shot} logs={run.logs} target={run.target} notice={run.notice} heading={top} onReset={reset} onStart={start} />;
  return (
    <div className="wrap run">
      <div className="run-side">
        <h1 className="h-run" tabIndex={-1} ref={top}>{run.error ? "진단하지 못했습니다" : "진단하고 있습니다"}</h1>
        {run.notice && <p className="notice">{run.notice}</p>}
        {run.error ? (
          <div role="alert"><p className="error">{run.error}</p></div>
        ) : null}
        <Progress stages={run.stages} logs={run.logs} stopped={!!run.error} />
        <div className="acts">
          {run.error && <button className="cta" type="button" onClick={() => start(run.target)}>다시 진단</button>}
          <button className="plain" type="button" onClick={reset}>{run.error ? "처음으로" : "그만두기"}</button>
        </div>
      </div>
      <Screen shot={run.shot} scan={run.scan} waiting={!run.error} address={"sample" in run.target ? `acme.example/${run.target.sample}` : run.target.url} />
    </div>
  );
}
