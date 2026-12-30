import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { CheckInfo, Outcome, Severity } from "./types";

export type Reason = { code: string; outcome: Outcome; by: "code" | "agent"; when: string; title: string; fix: string };
export type Criterion = CheckInfo & { barrier: string; see: string; agentGuide: string; reasons: Reason[] };

const SKILLS = path.join(process.cwd(), "skills");
const ORDER = ["image-alt", "contrast", "color-link", "zoom", "table-header", "keyboard", "focus-visible", "page-title", "link-purpose", "bypass", "label-in-name", "target-size", "page-lang", "form-label", "control-name"];

export const readSkill = (name: string) =>
  readFileSync(path.join(SKILLS, name, "SKILL.md"), "utf8").replace(/^---\n[\s\S]*?\n---\n/, "").trim();

export const parseCriterion = (text: string): Criterion => {
  const [, front, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text)!;
  const meta = Object.fromEntries(front.split("\n").map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()]));
  const section = (name: string) => new RegExp(`## ${name}\\n\\n([\\s\\S]*?)(?=\\n## |$)`).exec(body)?.[1].trim() ?? "";
  const reasons = section("판정 사유").split("\n").slice(2).map((row): Reason => {
    const [code, outcome, by, when, title, fix] = row.split("|").slice(1, -1).map((c) => c.trim());
    return { code, outcome: outcome as Outcome, by: by === "Agent" ? "agent" : "code", when, title, fix };
  });
  return {
    id: meta.id, title: meta.title, wcag: meta.wcag, level: meta.level, principle: meta.principle, kwcag: meta.kwcag,
    severity: meta.severity as Severity, affects: meta.affects.split(","), understanding: meta.understanding,
    barrier: section("누가 왜 불편한가"), see: section("무엇을 보나"), agentGuide: section("Agent가 정하는 것"), reasons,
  };
};

let cache: Criterion[] | null = null;
export function criteria(): Criterion[] {
  if (cache) return cache;
  const dir = path.join(SKILLS, "web-audit", "references");
  const all = readdirSync(dir).filter((f) => f.endsWith(".md")).map((f) => parseCriterion(readFileSync(path.join(dir, f), "utf8")));
  return (cache = all.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id)));
}
export const criterion = (id: string) => {
  const c = criteria().find((x) => x.id === id);
  if (!c) throw new Error(`모르는 검사 항목: ${id}`);
  return c;
};
export const info = ({ id, title, wcag, level, principle, kwcag, severity, affects, understanding }: Criterion): CheckInfo =>
  ({ id, title, wcag, level, principle, kwcag, severity, affects, understanding });
