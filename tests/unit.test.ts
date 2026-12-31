import assert from "node:assert/strict";
import { test } from "node:test";
import { missingProof, type Experiment } from "../src/agent/keyboard";
import { criteria } from "../src/lib/criteria";
import { isPublicIp, parseTarget, resolvePublic } from "../src/lib/guard";
import { spend, today, visitor } from "../src/lib/quota";
import { PLANTED } from "./planted";

test("기준 문서 15개를 모두 읽고, 사유마다 필요한 칸이 차 있다", () => {
  const all = criteria();
  assert.equal(all.length, 15);
  for (const c of all) {
    for (const v of [c.title, c.wcag, c.level, c.principle, c.barrier, c.see]) assert.ok(v, c.id);
    assert.match(c.understanding, /^https:\/\/www\.w3\.org\//);
    assert.ok(["critical", "serious", "moderate"].includes(c.severity));
    assert.ok(c.reasons.some((r) => r.outcome === "fail"), c.id);
    for (const r of c.reasons.filter((x) => x.outcome === "fail")) assert.ok(r.when && r.title && r.fix, `${c.id}/${r.code}`);
    if (c.reasons.some((r) => r.by === "agent") && c.id !== "keyboard") assert.ok(c.agentGuide, c.id);
  }
});

test("심은 문제 목록은 기준 문서에 있는 사유이고, 판정한 쪽도 맞다", () => {
  for (const by of ["code", "agent"] as const) for (const key of PLANTED[by]) {
    const [check, code] = key.split("/");
    assert.equal(criteria().find((c) => c.id === check)?.reasons.find((r) => r.code === code)?.by, by, key);
  }
});

test("내부 주소는 막고 공인 주소만 통과시킨다", async () => {
  for (const ip of ["127.0.0.1", "10.0.0.1", "172.20.1.1", "192.168.0.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "64:ff9b::7f00:1", "2002:7f00:1::", "2001:db8::1", "글자"]) assert.equal(isPublicIp(ip), false, ip);
  for (const ip of ["8.8.8.8", "172.32.0.1", "2606:4700::1111"]) assert.equal(isPublicIp(ip), true, ip);
  await assert.rejects(resolvePublic("localhost"));
  await assert.rejects(resolvePublic("[::1]"));
});

test("주소 입력을 정리하고 위험한 형식은 거절한다", () => {
  assert.equal(parseTarget(" www.w3.org/WAI ").href, "https://www.w3.org/WAI");
  for (const bad of ["file:///etc/passwd", "javascript:alert(1)", "http://user:pw@example.com", "https://example.com:8080", "localhost", ""]) assert.throws(() => parseTarget(bad));
  // 숫자로 쓴 주소는 URL이 127.0.0.1로 풀고, 연결할 때 IP 검사에서 막힙니다.
  assert.equal(isPublicIp(parseTarget("http://2130706433").hostname), false);
});

test("방문자 한도와 하루 전체 한도를 따로 센다", () => {
  const limits = { runs: 3, runsEach: 2, chats: 1, chatsEach: 1 };
  const day = { runs: 0, chats: 0, who: {} };
  assert.deepEqual([spend(day, "a", "runs", limits), spend(day, "a", "runs", limits), spend(day, "a", "runs", limits), spend(day, "b", "runs", limits), spend(day, "c", "runs", limits)], ["ok", "ok", "visitor", "ok", "day"]);
  assert.equal(spend(day, "a", "chats", limits), "ok");
  assert.equal(day.runs, 3);
});

test("날짜는 한국 시간이고, 방문자 해시는 날마다 바뀌며 IP를 담지 않는다", () => {
  assert.equal(today(Date.UTC(2026, 0, 1, 15, 0)), "2026-01-02");
  const h = new Headers({ "x-real-ip": "8.8.8.8" });
  assert.notEqual(visitor(h, "2026-01-01"), visitor(h, "2026-01-02"));
  assert.ok(!visitor(h).includes("8.8"));
});

test("키보드 결론은 실험 기록이 있어야 받는다", () => {
  const click = (changed: boolean): Experiment => ({ act: "click", changed });
  const press = (key: string, changed: boolean, focus: string | null = null, inside = false): Experiment => ({ act: "press", key, changed, focus, inside });
  assert.ok(missingProof("mouse-only", []));
  assert.ok(missingProof("mouse-only", [click(true), press("Enter", false)]));
  assert.ok(missingProof("mouse-only", [click(true), press("Enter", true), press("Space", false)]));
  assert.equal(missingProof("mouse-only", [click(true), press("Enter", false), press("Space", false)]), null);
  assert.ok(missingProof("cannot-close", [press("Enter", true), press("Tab", false)]));
  assert.ok(missingProof("cannot-close", [press("Enter", true), press("Escape", true), press("Tab", false)]));
  const opened = [press("Enter", true), press("Escape", false)];
  assert.equal(missingProof("cannot-close", [...opened, press("Tab", false, "e1", true), press("Tab", false, "e1", true)]), null);
  assert.ok(missingProof("cannot-close", [...opened, press("Tab", false, "e1", true), press("Tab", false, "e2", true)]), "아직 맴도는지 모름");
  assert.ok(missingProof("cannot-close", [...opened, press("Tab", false, "e1", true), press("Tab", false, "e9", false)]), "밖으로 나감");
  assert.ok(missingProof("operable", [click(true)]));
  assert.equal(missingProof("undecided", []), null);
});

test("분당 한도에 걸리면 다음 모델로 넘기고, 모두 걸리면 기다린다", async () => {
  const { takeTurns } = await import("../src/agent/model");
  const asked: string[] = [];
  let waits = 0;
  const send = (async (_u: unknown, init: RequestInit) => {
    const { model } = JSON.parse(String(init.body));
    asked.push(model);
    return new Response("{}", { status: model === "a" ? 429 : 200 });
  }) as typeof fetch;
  const go = takeTurns(["a", "b"], () => waits++, send);
  assert.equal((await go("https://x", { body: "{}" })).status, 200);
  await go("https://x", { body: "{}" });
  assert.deepEqual(asked, ["a", "b", "b"]);
  const stuck = takeTurns(["a"], () => waits++, send)("https://x", { body: "{}", signal: AbortSignal.timeout(50) });
  await assert.rejects(stuck);
  assert.equal(waits, 1);
});

test("한자나 가나가 섞인 문장은 기준 문서의 문장으로 바꾼다", async () => {
  const { korean } = await import("../src/agent/model");
  assert.equal(korean("그림은 장役に 같다.", "대신"), "대신");
  assert.equal(korean("화면독독기가 dialog(e2) 안을 읽습니다.", "대신"), "화면낭독기가 dialog 안을 읽습니다.");
  assert.equal(korean("화면낭독기", "대신"), "화면낭독기");
  assert.equal(korean("alt가 ‘검색’입니다. ", "대신"), "alt가 ‘검색’입니다.");
});

test("상태로 이미 틀린 선택지는 묻지 않는다", async () => {
  const { choicesFor } = await import("../src/agent/judge");
  const codes = (facts: Record<string, unknown>) => choicesFor({ check: "image-alt", facts }).map((r) => r.code);
  assert.deepEqual(codes({ alt: "" }), ["decorative", "hidden-info"]);
  assert.ok(!codes({ alt: "빨간 담요", inControl: null }).includes("describes-look"));
  assert.ok(codes({ alt: "돋보기", inControl: "button" }).includes("describes-look"));
});

test("답을 끝내지 못하는 모델은 끊고 다음 모델에게 묻는다", async () => {
  const { takeTurns } = await import("../src/agent/model");
  const send = ((_u: unknown, init: RequestInit) => JSON.parse(String(init.body)).model === "slow"
    ? new Promise((_, no) => init.signal!.addEventListener("abort", () => no(init.signal!.reason)))
    : Promise.resolve(new Response('{"ok":1}'))) as typeof fetch;
  const keep = setTimeout(() => {}, 1000);
  assert.deepEqual(await (await takeTurns(["slow", "fast"], () => {}, send, 40)("https://x", { body: "{}" })).json(), { ok: 1 });
  clearTimeout(keep);
});

test("보낸 말에서 진단할 페이지를 읽는다", async () => {
  const { readTarget } = await import("../src/lib/intent");
  const last = { url: "https://example.com/" };
  const cases: [string, typeof last | { sample: "acme-shop" } | null, unknown][] = [
    ["https://www.w3.org/WAI/ 접근성 진단해줘", null, { url: "https://www.w3.org/WAI/" }],
    ["https://www.w3.org/WAI/를 봐 주세요", null, { url: "https://www.w3.org/WAI/" }],
    ["https://ko.wikipedia.org/wiki/한국 진단해줘", null, { url: "https://ko.wikipedia.org/wiki/한국" }],
    ["example.com", null, { url: "example.com" }],
    ["(https://example.com/a?b=1).", null, { url: "https://example.com/a?b=1" }],
    ["ACME 마켓 접근성 진단해줘", null, { sample: "acme-shop" }],
    ["문제를 모두 고친 ACME 마켓도 진단해줘", { sample: "acme-shop" }, { sample: "acme-shop-fixed" }],
    ["다시 진단해줘", last, last],
    ["https://w3.org/ 도", last, { url: "https://w3.org/" }],
    ["https://example.com/ 에서 3번은 왜 문제예요?", last, null],
    ["1번 이미지를 hero.webp로 바꾸면 되나요?", last, null],
    ["진단 결과에서 무엇부터 고칠까요?", last, null],
    ["me@example.com", null, null],
    ["대체 텍스트 기준이 뭐예요?", null, null],
  ];
  for (const [text, before, want] of cases) assert.deepEqual(readTarget(text, before), want, text);
});
