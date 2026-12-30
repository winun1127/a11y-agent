import type { Page } from "playwright-core";
import { z } from "zod";
import { criterion, readSkill } from "@/lib/criteria";
import { ask, image, text, type Llm, type Part } from "./model";
import { crop, type Target } from "./page";

export type Verdict = { choice: string; evidence: string };
const PER_CALL = 8;

/** 한 검사 항목의 남은 요소를 정해진 선택지로 묻습니다. 답하지 않은 요소는 결과에 없습니다. */
export async function judge(llm: Llm, page: Page, check: string, targets: Target[], signal?: AbortSignal): Promise<Map<string, Verdict>> {
  const c = criterion(check);
  const choices = c.reasons.filter((r) => r.by === "agent");
  const schema = z.object({
    answers: z.array(z.object({
      id: z.string(),
      evidence: z.string().describe("판단의 근거로 실제로 본 것. 한국어 한 문장"),
      choice: z.enum(choices.map((r) => r.code) as [string, ...string[]]),
    })),
  });
  const system = [
    readSkill("web-audit"),
    `# 이번에 볼 항목: ${c.title} (WCAG ${c.wcag})`,
    c.agentGuide,
    "## 선택지",
    ...choices.map((r) => `- ${r.code}: ${r.when}`),
    "요소마다 근거를 먼저 적고, 그 근거에 맞는 선택지를 고르세요. 모든 id에 답하세요.",
  ].join("\n\n");

  const out = new Map<string, Verdict>();
  for (let i = 0; i < targets.length; i += PER_CALL) {
    const batch = targets.slice(i, i + PER_CALL);
    const parts: Part[] = [];
    for (const t of batch) {
      const { needsImage, around, suggested: _s, ...facts } = t.facts;
      parts.push(text(`<element id="${t.ref}">\n${JSON.stringify(facts)}\nHTML: ${t.html.slice(0, 700)}\n</element>`));
      const shot = needsImage ? await crop(page, t.rect, around ? 60 : 0) : null;
      if (shot) parts.push(text(`${t.ref}의 화면:`), image(shot));
    }
    const { answers } = await ask(llm, schema, "answers", system, parts, signal);
    for (const a of answers) if (batch.some((t) => t.ref === a.id)) out.set(a.id, { choice: a.choice, evidence: a.evidence });
  }
  return out;
}
