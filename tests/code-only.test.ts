import assert from "node:assert/strict";
import { test } from "node:test";
import { audit } from "../src/agent/graph";
import { toEarl, toMarkdown } from "../src/lib/export";
import type { AuditEvent, SampleId } from "../src/lib/types";
import { keys, PLANTED } from "./planted";

const run = async (sample: SampleId) => {
  const events: AuditEvent[] = [];
  const report = await audit({ target: { sample }, llm: null, deadline: Date.now() + 200_000, emit: (e) => events.push(e) });
  return { report, events };
};

test("모델 없이도 코드가 맡은 11가지를 찾고, 나머지는 추측하지 않고 확인할 것으로 남긴다", async () => {
  const { report, events } = await run("acme-shop");
  assert.deepEqual(keys(report.findings), [...PLANTED.code].sort());
  assert.ok(report.findings.every((f) => f.by === "code"));
  assert.ok(report.review.length > 0);
  assert.equal(report.usedAgent, false);
  for (const c of ["contrast", "zoom", "page-lang", "focus-visible", "target-size", "color-link", "label-in-name"]) assert.equal(report.findings.find((f) => f.check === c)?.verification.state, "verified", c);
  assert.equal(events.at(-1)?.type, "report");
  assert.match(toMarkdown(report), /명도 대비/);
  assert.ok(JSON.stringify(toEarl(report)).includes("earl:failed"));
});

test("개선판에서는 문제를 만들어 내지 않는다", async () => {
  assert.deepEqual(keys((await run("acme-shop-fixed")).report.findings), []);
});
