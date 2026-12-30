import { OUTCOME, SEVERITY, type Report } from "./types";

export const fixText = (f: Report["findings"][number]) =>
  [f.fix.html, f.fix.css && `/* 요소에 더할 스타일 */\n${f.fix.css.replace(/;?\s*$/, ";")}`, f.fix.focusCss && `/* 초점을 받았을 때 */\n:focus-visible {\n  ${f.fix.focusCss.replace(/;?\s*$/, ";").replace(/;\s*(?=\S)/g, ";\n  ")}\n}`].filter(Boolean).join("\n\n");

export function toMarkdown(r: Report): string {
  const check = (id: string) => r.checks.find((c) => c.id === id)!;
  return [
    `# 웹 접근성 진단: ${r.title || r.url}`, "", `- 주소: ${r.url}`, `- 진단한 때: ${r.startedAt}`, `- 기준: WCAG 2.2 A, AA 가운데 ${r.checks.length}개 항목`, `- 판정: 코드 ${r.counts.codeDecided}개, Agent ${r.counts.agentDecided}개`, "",
    `## 문제 ${r.findings.length}건`,
    ...r.findings.flatMap((f) => ["", `### ${f.id}. ${f.title}`, "", `- ${SEVERITY[f.severity]}, ${check(f.check).title} (WCAG ${check(f.check).wcag})`, `- 있는 곳: ${f.places.length}곳, \`${f.places[0].selector}\``, `- 근거: ${f.evidence}`, "", f.barrier, "", f.howToFix, "", "```html", f.html, "```", ...(fixText(f) ? ["", "고친 코드", "", "```html", fixText(f), "```"] : []), "", `다시 검사: ${f.verification.how}`]),
    "", "## 항목별 결과", "", "| 항목 | WCAG | 실패 | 확인 필요 | 통과 |", "| --- | --- | --- | --- | --- |",
    ...r.results.map((x) => `| ${check(x.check).title} | ${check(x.check).wcag} | ${x.fail} | ${x.cantTell} | ${x.pass} |`), "",
    "자동 진단은 접근성 전체를 보증하지 않습니다. 확인 필요로 남은 것과 실제 사용자의 경험은 사람이 확인해야 합니다.", "",
  ].join("\n");
}

/** W3C의 EARL 1.0 어휘로 내보냅니다. https://www.w3.org/TR/EARL10-Schema/ */
export function toEarl(r: Report) {
  const outcome = { fail: "earl:failed", cantTell: "earl:cantTell", pass: "earl:passed" } as const;
  const assert = (check: string, result: keyof typeof outcome, description: string, pointer?: string) => {
    const c = r.checks.find((x) => x.id === check)!;
    return { "@type": "earl:Assertion", "earl:mode": "earl:automatic", "earl:subject": { "@id": r.url }, "earl:test": { "@id": c.understanding, "dct:title": `${c.wcag} ${c.title}` }, "earl:result": { "@type": "earl:TestResult", "earl:outcome": { "@id": outcome[result] }, "dct:description": description, ...(pointer ? { "earl:pointer": pointer } : {}) } };
  };
  return {
    "@context": { earl: "http://www.w3.org/ns/earl#", dct: "http://purl.org/dc/terms/" },
    "@graph": [
      ...r.findings.flatMap((f) => f.places.map((p) => assert(f.check, "fail", f.title, p.selector))),
      ...r.review.flatMap((v) => v.places.map((p) => assert(v.check, "cantTell", v.note, p.selector))),
      ...r.results.filter((x) => x.pass && !x.fail && !x.cantTell).map((x) => assert(x.check, "pass", OUTCOME.pass)),
    ],
  };
}
