import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { BlobPreconditionFailedError, get, put } from "@vercel/blob";

/**
 * 하루 사용량 한도. 모델을 부르기 전에 자리를 먼저 잡고, 저장소에 닿지 못하면 모델을 쓰지 않습니다.
 * 방문자는 IP를 날짜와 섞어 만든 짧은 해시로만 구분하고 IP 자체는 남기지 않습니다.
 */
const num = (name: string, fallback: number) => { const n = Number(process.env[name]); return Number.isFinite(n) && process.env[name] ? n : fallback; };
export const LIMITS = {
  runs: num("DAILY_RUNS", 60),
  runsEach: num("DAILY_RUNS_PER_VISITOR", 6),
  chats: num("DAILY_CHATS", 200),
  chatsEach: num("DAILY_CHATS_PER_VISITOR", 20),
};
type Kind = "runs" | "chats";
type Day = { runs: number; chats: number; who: Record<string, [runs: number, chats: number]> };
const empty = (): Day => ({ runs: 0, chats: 0, who: {} });

type Store = { read(day: string): Promise<{ data: Day; etag: string | null }>; write(day: string, data: Day, etag: string | null): Promise<boolean> };

const blob: Store = {
  async read(day) {
    const r = await get(`quota/${day}.json`, { access: "private", useCache: false });
    if (!r || r.statusCode !== 200) return { data: empty(), etag: null };
    return { data: (await new Response(r.stream).json()) as Day, etag: r.blob.etag };
  },
  async write(day, data, etag) {
    try {
      await put(`quota/${day}.json`, JSON.stringify(data), { access: "private", contentType: "application/json", ...(etag ? { allowOverwrite: true, ifMatch: etag } : { allowOverwrite: false }) });
      return true;
    } catch (e) {
      // 다른 요청이 먼저 썼습니다. 처음 만드는 경우의 충돌도 다시 읽으면 풀립니다.
      if (e instanceof BlobPreconditionFailedError || /exists/i.test((e as Error).message)) return false;
      throw e;
    }
  },
};
const FILE = ".quota.json";
const local: Store = {
  async read(day) {
    const all = JSON.parse(await readFile(FILE, "utf8").catch(() => "{}"));
    return { data: all[day] ?? empty(), etag: null };
  },
  async write(day, data) { await writeFile(FILE, JSON.stringify({ [day]: data })); return true; },
};
const store = (): Store | null => (process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID ? blob : process.env.VERCEL ? null : local);

/** 한국 시간 기준 날짜 */
export const today = (now = Date.now()) => new Date(now + 9 * 3600_000).toISOString().slice(0, 10);
export const visitor = (headers: Headers, day = today()) =>
  createHash("sha256").update(`${day}|${process.env.VERCEL_PROJECT_ID ?? "local"}|${headers.get("x-vercel-forwarded-for") ?? headers.get("x-real-ip") ?? "local"}`).digest("base64url").slice(0, 12);

export function spend(day: Day, who: string, kind: Kind, limits = LIMITS): "ok" | "day" | "visitor" {
  const at = kind === "runs" ? 0 : 1;
  const mine = day.who[who] ?? [0, 0];
  if (day[kind] >= limits[kind]) return "day";
  if (mine[at] >= (kind === "runs" ? limits.runsEach : limits.chatsEach)) return "visitor";
  day[kind]++;
  mine[at]++;
  day.who[who] = mine;
  return "ok";
}

export async function reserve(headers: Headers, kind: Kind): Promise<"ok" | "day" | "visitor" | "off"> {
  const s = store();
  if (!s) return "off";
  const day = today();
  const who = visitor(headers, day);
  try {
    for (let i = 0; i < 6; i++) {
      const { data, etag } = await s.read(day);
      const answer = spend(data, who, kind);
      if (answer !== "ok") return answer;
      if (await s.write(day, data, etag)) return "ok";
      await new Promise((r) => setTimeout(r, 60 + Math.random() * 200));
    }
  } catch (e) {
    console.error("quota", (e as Error).message);
  }
  return "off";
}

export async function left(headers: Headers): Promise<{ runs: number; mine: number } | null> {
  const s = store();
  if (!s) return null;
  try {
    const day = today();
    const { data } = await s.read(day);
    return { runs: Math.max(0, LIMITS.runs - data.runs), mine: Math.max(0, Math.min(LIMITS.runs - data.runs, LIMITS.runsEach - (data.who[visitor(headers, day)]?.[0] ?? 0))) };
  } catch (e) {
    console.error("quota", (e as Error).message);
    return null;
  }
}
