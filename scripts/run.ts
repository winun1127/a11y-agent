// 터미널에서 한 번 진단해 봅니다: node --import tsx scripts/run.ts acme-shop | https://example.com
import { audit } from "../src/agent/graph";
import { connect } from "../src/agent/model";
import { parseTarget } from "../src/lib/guard";
import { SAMPLES, type SampleId } from "../src/lib/types";

const arg = process.argv[2] ?? "acme-shop";
const target = arg in SAMPLES ? { sample: arg as SampleId } : { url: parseTarget(arg) };
const report = await audit({
  target, llm: connect(null), deadline: Date.now() + 280_000,
  emit: (e) => { if (e.type === "log") console.log(`[${e.stage}/${e.by}] ${e.text}${e.detail ? ` — ${e.detail}` : ""}`); else if (e.type === "stage" && e.state === "done") console.log(`== ${e.stage}: ${e.note ?? ""}`); },
});
for (const f of report.findings) console.log(`\n${f.id}. [${f.check}/${f.reason}/${f.by}] ${f.title} ×${f.places.length}\n   ${f.evidence}\n   ${JSON.stringify(f.fix)}\n   ${f.verification.state}: ${f.verification.how}\n   ${f.places.map((p) => `${p.label} ${JSON.stringify(p.rect)} ${p.selector}`).slice(0, 4).join("\n   ")}`);
console.log("\n확인 필요", report.review.map((r) => `${r.check}(${r.places.length}) ${r.note}: ${r.places.map((p) => p.label).join(" / ")}`), report.counts, report.seconds + "초", report.tokens);
