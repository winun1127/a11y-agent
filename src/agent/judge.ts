import type { Page } from "playwright-core";
import { z } from "zod";
import { criterion, readSkill } from "@/lib/criteria";
import { ask, image, korean, text, type Llm, type Part } from "./model";
import { crop, type Target } from "./page";

export type Verdict = { choice: string; evidence: string };
/** 물어볼 요소와 그 순간의 화면. 페이지가 바뀌어도 되도록 미리 담아 둡니다. */
export type Question = { check: string; target: Target; shot: Buffer | null };
const PER_CALL = 9;

/** 요소의 상태로 이미 틀린 것이 정해지는 선택지는 처음부터 보여 주지 않습니다. */
export function choicesFor({ check, facts }: Pick<Target, "check" | "facts">) {
  const all = criterion(check).reasons.filter((r) => r.by === "agent");
  if (check !== "image-alt") return all;
  const open = facts.alt ? ["equivalent", "wording-differs", "contradicts", "omits-text", ...(facts.inControl ? ["describes-look"] : [])] : ["decorative", "hidden-info"];
  return all.filter((r) => open.includes(r.code));
}

export const question = async (page: Page, target: Target): Promise<Question> =>
  ({ check: target.check, target, shot: target.facts.needsImage ? await crop(page, target.rect, target.facts.around ? 60 : 0) : null });

/** 남은 요소를 정해진 선택지로 묻습니다. 결과는 질문과 같은 순서이고, 제대로 답하지 않은 자리는 null입니다. */
export async function judge(llm: Llm, questions: Question[], signal?: AbortSignal): Promise<(Verdict | null)[]> {
  const batches = Array.from({ length: Math.ceil(questions.length / PER_CALL) }, (_, i) => questions.slice(i * PER_CALL, (i + 1) * PER_CALL));
  // 한 묶음이 실패해도 나머지 답은 살립니다. 모두 실패했을 때만 오류로 봅니다.
  const done = await Promise.allSettled(batches.map((b) => judgeOnce(llm, b, signal)));
  const broken = done.find((d) => d.status === "rejected");
  if (broken && done.every((d) => d.status === "rejected")) throw broken.reason;
  return done.flatMap((d, i) => (d.status === "fulfilled" ? d.value : batches[i].map(() => null)));
}

async function judgeOnce(llm: Llm, batch: Question[], signal?: AbortSignal): Promise<(Verdict | null)[]> {
  const checks = [...new Set(batch.map((q) => q.check))].map(criterion);
  const choicesOf = (c: (typeof checks)[number]) => c.reasons.filter((r) => r.by === "agent");
  const schema = z.object({
    answers: z.array(z.object({
      id: z.string(),
      evidence: z.string().describe("판단의 근거로 실제로 본 것. 한국어 한 문장"),
      choice: z.enum([...new Set(checks.flatMap((c) => choicesOf(c).map((r) => r.code)))] as [string, ...string[]]),
    })),
  });
  const system = [
    readSkill("web-audit"),
    ...checks.map((c) => [`# 항목 ${c.id}: ${c.title} (WCAG ${c.wcag})`, c.agentGuide, "선택지:", ...choicesOf(c).map((r) => `- ${r.code}: ${r.when}`)].join("\n\n")),
    "요소마다 근거를 먼저 적고, 그 근거에 맞는 답을 요소에 적힌 ‘고를 수 있는 답’에서만 고르세요. 모든 id에 답하세요. 근거는 한글로 씁니다.",
  ].join("\n\n");
  const parts: Part[] = [];
  batch.forEach(({ check, target, shot }, i) => {
    const { needsImage: _n, around: _a, suggested: _s, ...facts } = target.facts;
    parts.push(text(`<element id="q${i + 1}" 항목="${check}" 고를 수 있는 답="${choicesFor(target).map((r) => r.code).join(", ")}">\n${JSON.stringify(facts)}\nHTML: ${target.html.slice(0, 700)}\n</element>`));
    if (shot) parts.push(text(`q${i + 1}의 화면:`), image(shot));
  });
  const { answers } = await ask(llm, schema, "answers", system, parts, signal);
  return batch.map((q, i) => {
    const a = answers.find((x) => x.id === `q${i + 1}`);
    const r = choicesFor(q.target).find((x) => x.code === a?.choice);
    return a && r ? { choice: r.code, evidence: korean(a.evidence, `${r.when}.`) } : null;
  });
}
