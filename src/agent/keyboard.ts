import { tool } from "@langchain/core/tools";
import { createAgent } from "langchain";
import { z } from "zod";
import { readSkill } from "@/lib/criteria";
import type { Opened } from "@/lib/browser";
import { countTokens, type Llm } from "./model";
import { byRef, call, type Observation, type Seen, type Target } from "./page";

const KEYS = ["Tab", "Shift+Tab", "Enter", "Space", "Escape", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"] as const;
const LIMIT = 12;
/** focus는 누른 뒤 초점이 있는 요소, inside는 그 요소가 새로 열린 것 안에 있는지 */
export type Experiment = { act: "click" | "press"; key?: string; changed: boolean; focus?: string | null; inside?: boolean };
export type Conclusion = { verdict: "mouse-only" | "cannot-close" | "operable" | "undecided"; evidence: string; culprit: string | null };

/** 결론이 실험 기록과 맞는지 봅니다. 맞지 않으면 무엇이 빠졌는지 돌려줍니다. */
export function missingProof(verdict: Conclusion["verdict"], log: Experiment[]): string | null {
  const pressed = (k: string, changed?: boolean) => log.some((e) => e.act === "press" && e.key === k && (changed === undefined || e.changed === changed));
  const openAt = log.findIndex((e) => e.act === "press" && ["Enter", "Space", "ArrowDown", "ArrowUp"].includes(e.key!) && e.changed);
  if (verdict === "mouse-only") {
    if (!log.some((e) => e.act === "click" && e.changed)) return "클릭으로 화면이 바뀐 기록이 없습니다";
    if (openAt >= 0) return "키보드로도 화면이 바뀐 기록이 있습니다";
    if (!pressed("Enter") || !pressed("Space")) return "Enter와 Space를 모두 눌러 보지 않았습니다";
  }
  if (verdict === "cannot-close") {
    if (openAt < 0) return "키보드로 연 기록이 없습니다";
    const after = log.slice(openAt + 1);
    if (!after.some((e) => e.key === "Escape")) return "연 뒤에 Escape를 눌러 보지 않았습니다";
    if (after.some((e) => e.key === "Escape" && e.changed)) return "Escape로 화면이 바뀐 기록이 있습니다";
    // 초점이 밖으로 나갈 수 있으면 갇힌 것이 아닙니다. 메뉴를 Escape로 닫지 못하는 것만으로는 실패가 아닙니다.
    const tabs = after.filter((e) => e.key === "Tab" || e.key === "Shift+Tab");
    if (tabs.some((e) => !e.inside)) return "Tab으로 초점이 새로 열린 것 밖으로 나간 기록이 있습니다. 갇히지 않았으므로 operable입니다";
    if (tabs.length < 2 || new Set(tabs.map((e) => e.focus)).size === tabs.length) return "초점이 안에 갇히는지 아직 모릅니다. Tab을 더 눌러 밖으로 나가는지, 같은 자리로 돌아오는지 보세요";
  }
  if (verdict === "operable" && openAt < 0) return "키보드로 화면이 바뀐 기록이 없습니다";
  return null;
}

/** 메뉴나 대화상자 하나를 직접 조작해 결론을 냅니다. */
export async function operate(llm: Llm, opened: Opened, widget: Target, onStep: (text: string) => void, signal?: AbortSignal): Promise<Conclusion> {
  const { page } = opened;
  const log: Experiment[] = [];
  let used = 0;
  let done: Conclusion | null = null;
  let self = widget.ref;

  const start = async () => {
    await opened.reopen();
    self = (await call<string | null>(page, "bySelector", widget.selector)) ?? "";
    if (!self) throw new Error("요소를 다시 찾지 못했습니다");
    await call(page, "visibleSet");
  };
  const act = async (e: Omit<Experiment, "changed">, run: () => Promise<unknown>) => {
    if (done) return "이미 결론을 냈습니다.";
    if (++used > LIMIT) return "도구를 모두 썼습니다. conclude로 결론을 내세요.";
    const before = await call<string[]>(page, "state");
    const failed = await run().then(() => null, (x: Error) => x.message.split("\n")[0]);
    await page.waitForTimeout(300);
    const now = await call<Observation>(page, "observe", before);
    const fresh = await call<Seen[]>(page, "appeared");
    log.push({ ...e, changed: now.changed, focus: now.focus?.ref ?? null, inside: !!now.focus?.inside });
    onStep(`${e.act === "click" ? "마우스로 클릭" : `${e.key} 키`}: ${now.changed ? "화면이 바뀜" : "변화 없음"}`);
    return [
      failed && `동작 오류: ${failed}`,
      now.changed ? `화면이 바뀌었습니다 (나타남 ${now.added}, 사라짐 ${now.removed}).` : "화면이 바뀌지 않았습니다.",
      `지금 초점: ${now.focus ? `${now.focus.ref} <${now.focus.tag}> “${now.focus.name}”` : "없음"}`,
      fresh.length ? `처음과 비교해 새로 보이는 것:\n${fresh.map((f) => `- ${f.ref} <${f.tag}>${f.role ? ` role=${f.role}` : ""} “${f.name}” ${f.focusable ? "초점 가능" : "초점 불가"}`).join("\n")}` : "처음과 비교해 새로 보이는 것: 없음",
    ].filter(Boolean).join("\n");
  };

  const focusSelf = async () => { await (await byRef(page, self))!.focus(); };
  const tools = [
    tool(async ({ fresh, keys }: { fresh: boolean; keys: (typeof KEYS)[number][] }) => {
      if (fresh) { await start(); await focusSelf(); }
      const said: string[] = fresh ? ["처음 상태로 되돌리고 맡은 요소에 초점을 두었습니다."] : [];
      for (const key of keys) {
        const n = log.length;
        said.push(`[${key}] ${await act({ act: "press", key }, () => page.keyboard.press(key))}`);
        if (log.length === n) break;
        if (log[n].changed && key !== keys.at(-1)) { said.push("화면이 바뀌어 남은 키는 누르지 않았습니다."); break; }
      }
      return said.join("\n");
    }, {
      name: "press",
      description: "키를 차례로 누르고, 누를 때마다 화면과 초점이 어떻게 됐는지 알려 줍니다. 화면이 바뀌면 남은 키는 누르지 않고 멈춥니다.",
      schema: z.object({ fresh: z.boolean().describe("true면 페이지를 처음 상태로 되돌리고 맡은 요소에 초점을 둔 뒤 누릅니다. 이어서 누르려면 false"), keys: z.array(z.enum(KEYS)).min(1).max(5) }),
    }),
    tool(async (c: { verdict: Conclusion["verdict"]; evidence: string; culpritRef: string | null }) => {
      const lack = missingProof(c.verdict, log);
      if (lack && used < LIMIT) { onStep(`결론 반려: ${lack}`); return `거절했습니다. ${lack}.`; }
      done = { verdict: lack ? "undecided" : c.verdict, evidence: c.evidence, culprit: null };
      if (c.culpritRef) done.culprit = (await call<{ selector: string } | null>(page, "byRef", c.culpritRef))?.selector ?? null;
      return "결론을 받았습니다.";
    }, {
      name: "conclude",
      description: "결론을 냅니다. 받아들여지면 일이 끝납니다.",
      returnDirect: false,
      schema: z.object({
        verdict: z.enum(["mouse-only", "cannot-close", "operable", "undecided"]),
        evidence: z.string().describe("어떤 키를 눌렀을 때 어떻게 됐는지. 한국어 한두 문장. e12 같은 번호는 쓰지 않습니다"),
        culpritRef: z.string().nullable().describe("고쳐야 할 요소가 맡은 요소가 아니라 다른 것이면 그 번호 (예: 초점을 받지 못하는 닫기). 아니면 null"),
      }),
    }),
  ];

  await start();
  const clicked = await act({ act: "click" }, async () => (await byRef(page, self))!.click({ timeout: 2_500 }));
  const agent = createAgent({ model: llm.chat, tools, systemPrompt: readSkill("keyboard") });
  const stop = new AbortController();
  const both = signal ? AbortSignal.any([signal, stop.signal]) : stop.signal;
  const stream = await agent.stream(
    { messages: [{ role: "user", content: `맡은 요소: “${widget.label}” (${self})\nHTML: ${widget.html.slice(0, 600)}\n\n코드가 먼저 마우스로 눌러 본 결과:\n${clicked}` }] },
    { streamMode: "updates", recursionLimit: 40, signal: both },
  );
  try {
    for await (const update of stream) {
      for (const part of Object.values(update as Record<string, { messages?: unknown[] }>)) countTokens(llm, part?.messages ?? []);
      if (done) break;
    }
  } finally {
    stop.abort();
  }
  return done ?? { verdict: "undecided", evidence: "정해진 횟수 안에 결론을 내지 못했습니다.", culprit: null };
}
