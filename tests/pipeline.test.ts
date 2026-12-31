import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { ChatEvent } from "../src/agent/chat";
import type { AuditEvent } from "../src/lib/types";
import { startFakeModel } from "./fake-model";
import { keys, PLANTED } from "./planted";

// 가짜 모델로 단계 사이의 연결만 봅니다. 진단 품질은 npm run eval로 실제 모델과 잽니다.
let fake: Awaited<ReturnType<typeof startFakeModel>>;
before(async () => {
  fake = await startFakeModel();
  Object.assign(process.env, { OPENAI_API_KEY: "test", OPENAI_BASE_URL: fake.url, OPENAI_MODEL: "fake", NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1" });
});
after(() => fake.close());

test("Agent까지 돌면 심은 문제 21가지가 모두 보고서에 오르고, 증거 없는 결론은 반려된다", async () => {
  const { audit } = await import("../src/agent/graph");
  const { connect } = await import("../src/agent/model");
  const events: AuditEvent[] = [];
  const report = await audit({ target: { sample: "acme-shop" }, llm: connect(null), deadline: Date.now() + 200_000, emit: (e) => events.push(e) });
  assert.deepEqual(keys(report.findings), [...PLANTED.code, ...PLANTED.agent].sort());
  assert.deepEqual(report.findings.map((f) => f.id), report.findings.map((_, i) => String(i + 1)));
  assert.ok(events.some((e) => e.type === "log" && e.text.startsWith("결론 반려")));
  assert.ok(report.findings.filter((f) => ["mouse-only", "cannot-close"].includes(f.reason)).every((f) => f.verification.state === "manual"));
  assert.ok(report.tokens > 0);
});

test("후속 대화는 수정 코드를 시험하고, 도구 안에서 오간 판정 원문을 답에 섞지 않는다", async () => {
  const { chat } = await import("../src/agent/chat");
  const { connect } = await import("../src/agent/model");
  const events: ChatEvent[] = [];
  await chat({
    target: { sample: "acme-shop" },
    findings: [{ id: "1", check: "image-alt", title: "t", evidence: "e", howToFix: "h", html: "<img>", selector: ".search img", fix: "{}", verification: "v", count: 1 }],
    messages: [{ role: "user", text: "고쳐 봐도 되나요?" }],
  }, { sample: "acme-shop" }, connect(null)!, (e) => events.push(e), AbortSignal.timeout(60_000));
  const said = events.filter((e) => e.type === "text").map((e) => e.text).join("");
  const call = events.find((e) => e.type === "tool");
  const result = events.find((e) => e.type === "tool-result");
  assert.ok(call && result && call.id === result.id && !result.failed);
  assert.match(result.output, /^(통과|실패|자동으로)/);
  assert.match(said, /시험한 결과/);
  assert.doesNotMatch(said, /"answers"/);
});
