import type { Target } from "./intent";
import type { AuditEvent, Rect, Report, Stage } from "./types";

export type Shot = { src: string; width: number; height: number };
export type LogLine = Extract<AuditEvent, { type: "log" }>;
export type StageState = { state: "start" | "done"; note?: string };
export type Run = { target: Target; shot: Shot | null; stages: Partial<Record<Stage, StageState>>; logs: LogLine[]; scan: { check: string; rects: Rect[] } | null; notice: string | null; error: string | null; report: Report | null };
export type ToolCall = { id: string; name: string; input: unknown; output?: string; failed?: boolean };

export type Turn =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "assistant"; kind: "text"; text: string; tools: ToolCall[]; error?: string; done: boolean }
  | { id: string; role: "assistant"; kind: "audit"; run: Run };
export type AuditTurn = Extract<Turn, { kind: "audit" }>;
export type Conversation = { id: string; title: string; at: number; turns: Turn[] };

export const newRun = (target: Target): Run => ({ target, shot: null, stages: {}, logs: [], scan: null, notice: null, error: null, report: null });

export function reduce(r: Run, e: AuditEvent): Run {
  switch (e.type) {
    case "stage": return { ...r, stages: { ...r.stages, [e.stage]: { state: e.state, note: e.note } }, scan: e.stage === "collect" && e.state === "done" ? null : r.scan };
    case "shot": return { ...r, shot: { src: e.src, width: e.width, height: e.height } };
    case "targets": return { ...r, scan: e };
    case "log": return { ...r, logs: [...r.logs, e] };
    case "notice": return { ...r, notice: e.text };
    case "error": return { ...r, error: e.message };
    case "report": return { ...r, report: e.report };
  }
}

/** 대화는 서버에 두지 않고 이 브라우저의 IndexedDB에만 남깁니다. 쓸 수 없는 환경이면 새로고침 전까지만 남습니다. */
const KEEP = 20;
const open = () => new Promise<IDBDatabase>((ok, no) => {
  const q = indexedDB.open("a11y-agent", 1);
  q.onupgradeneeded = () => q.result.createObjectStore("conversations", { keyPath: "id" });
  q.onsuccess = () => ok(q.result);
  q.onerror = () => no(q.error);
});
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise((ok, no) => { const q = f(db.transaction("conversations", mode).objectStore("conversations")); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  } finally { db.close(); }
}
export const saved = {
  async all(): Promise<Conversation[]> {
    const list = (await run("readonly", (s) => s.getAll() as IDBRequest<Conversation[]>).catch(() => [])).sort((a, b) => b.at - a.at);
    list.slice(KEEP).forEach((c) => saved.remove(c.id));
    return list.slice(0, KEEP);
  },
  put: (c: Conversation) => run("readwrite", (s) => s.put(c)).catch(() => {}),
  remove: (id: string) => run("readwrite", (s) => s.delete(id)).catch(() => {}),
};
