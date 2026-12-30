/**
 * 실제 모델로 심은 문제를 얼마나 찾는지, 다시 돌려도 같은지 잽니다.
 * npm run eval -- 3   (두 페이지를 세 번씩. 모델 비용이 듭니다)
 */
import { audit } from "../src/agent/graph";
import { connect } from "../src/agent/model";
import type { SampleId } from "../src/lib/types";
import { keys, PLANTED } from "../tests/planted";

const times = Number(process.argv[2] ?? 3);
const planted = [...PLANTED.code, ...PLANTED.agent];
if (!connect(null)) { console.error("OPENAI_API_KEY나 AI_GATEWAY_API_KEY가 필요합니다"); process.exit(1); }

const run = async (sample: SampleId) => {
  const r = await audit({ target: { sample }, llm: connect(null), deadline: Date.now() + 240_000, emit: () => {} });
  return { found: keys(r.findings), verified: r.findings.filter((f) => f.verification.state === "verified").length, fixable: r.findings.filter((f) => f.verification.state !== "manual").length, seconds: r.seconds, tokens: r.tokens, model: r.model };
};
type Run = Awaited<ReturnType<typeof run>>;
const broken: Run[] = [];
for (let i = 0; i < times; i++) {
  const [a, b] = await Promise.all([run("acme-shop"), run("acme-shop-fixed")]);
  broken.push(a);
  console.log(`${i + 1}회: 찾음 ${planted.filter((k) => a.found.includes(k)).length}/${planted.length}`, "놓침", planted.filter((k) => !a.found.includes(k)), "더 찾음", a.found.filter((k) => !planted.includes(k)), "개선판 오탐", b.found, `수정 확인 ${a.verified}/${a.fixable}`, `${a.seconds}초 ${a.tokens}토큰`);
}
const same = broken.every((r) => JSON.stringify(r.found) === JSON.stringify(broken[0].found));
console.log(`\n모델 ${broken[0].model}, ${times}회 반복 결과가 ${same ? "모두 같음" : "다름"}`);
