import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { z } from "zod";
import { openPage, SAMPLE_ORIGIN, type Opened } from "@/lib/browser";
import { criteria, criterion, info, readSkill, type Reason } from "@/lib/criteria";
import type { AuditEvent, CriterionResult, Finding, Fix, Place, Report, SampleId, Stage, Verification } from "@/lib/types";
import { judge, question, type Question } from "./judge";
import { operate } from "./keyboard";
import { ask, image, korean, text, type Llm, type Part } from "./model";
import { byRef, call, crop, focusLooksDifferent, walkFocus, type Observation, type Target } from "./page";

const MAX_SHOT = 6_000;
/** 스크립트를 고쳐야 하는 문제라 HTML과 CSS만 바꿔서는 확인할 수 없는 사유 */
const NEEDS_SCRIPT = new Set(["mouse-only", "cannot-close"]);
const NO_FIX: Fix = { html: null, css: null, focusCss: null };

/** 확정된 문제. 보고서 문장과 수정 코드는 아직 없습니다. */
type Issue = { id: string; check: string; reason: Reason; by: "code" | "agent"; evidence: string; targets: Target[] };
type Draft = { title: string; barrier: string; howToFix: string; fix: Fix };

const State = Annotation.Root({
  targets: Annotation<Target[]>({ reducer: (_, b) => b, default: () => [] }),
  issues: Annotation<Issue[]>({ reducer: (a, b) => a.concat(b), default: () => [] }),
  passes: Annotation<{ check: string; by: "code" | "agent" }[]>({ reducer: (a, b) => a.concat(b), default: () => [] }),
  review: Annotation<Report["review"]>({ reducer: (a, b) => a.concat(b), default: () => [] }),
  drafts: Annotation<Record<string, Draft>>({ reducer: (a, b) => ({ ...a, ...b }), default: () => ({}) }),
  checked: Annotation<Record<string, Verification>>({ reducer: (a, b) => ({ ...a, ...b }), default: () => ({}) }),
  round: Annotation<number>({ reducer: (_, b) => b, default: () => 0 }),
});
type S = typeof State.State;

export type AuditInput = {
  target: { sample: SampleId } | { url: URL };
  llm: Llm | null;
  emit: (e: AuditEvent) => void;
  signal?: AbortSignal;
  /** 이 시각이 지나면 새 일을 벌이지 않고 정리합니다 */
  deadline: number;
};

const place = (t: Target): Place => ({ ref: t.ref, selector: t.selector, rect: t.rect, label: t.label });
const reasonOf = (check: string, code: string) => criterion(check).reasons.find((r) => r.code === code)!;

function codeEvidence(t: Target): string {
  const f = t.facts as Record<string, string | number | null | undefined>;
  switch (`${t.check}/${t.reason}`) {
    case "contrast/low": return `글자 ${f.color}, 배경 ${f.background}의 대비는 ${f.ratio}:1입니다. ${f.need}:1 이상이어야 합니다.`;
    case "color-link/color-only": return `링크와 주변 글자의 대비가 ${f.ratio}:1이고 밑줄이 없습니다.`;
    case "zoom/blocked": return `viewport 값이 “${f.content}”입니다.`;
    case "image-alt/placeholder": return `대체 텍스트가 “${f.alt}”입니다.`;
    case "label-in-name/mismatch": return `화면에는 “${f.visible}”, 코드에는 “${f.name}”입니다.`;
    case "target-size/small": return `크기가 ${f.width}×${f.height}px이고 이웃과 붙어 있습니다.`;
    case "page-lang/mismatch": return `lang은 “${f.lang}”인데 글자의 ${f.hangulShare}%가 한글입니다.`;
    case "focus-visible/invisible": return "초점을 받기 전과 후의 화면이 한 픽셀도 다르지 않았습니다.";
    case "keyboard/not-focusable": return "마우스로 누르면 화면이 바뀌지만 Tab으로는 닿을 수 없습니다.";
    default: return `${reasonOf(t.check, t.reason).when}.`;
  }
}

/** 같은 문제를 하나로 묶습니다. 대비처럼 원인이 같은 요소는 group이 같습니다. */
function toIssues(targets: Target[], by: "code" | "agent", evidence: (t: Target) => string): Issue[] {
  const groups = new Map<string, Target[]>();
  for (const t of targets) {
    const key = `${t.check}|${t.reason}|${t.group ?? t.selector}`;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  return [...groups.values()].map((list) => ({ id: `${list[0].check}:${list[0].reason}:${list[0].ref}`, check: list[0].check, reason: reasonOf(list[0].check, list[0].reason), by, evidence: evidence(list[0]), targets: list }));
}

export async function audit({ target, llm, emit, signal, deadline }: AuditInput): Promise<Report> {
  const started = Date.now();
  const late = (spare = 0) => Date.now() > deadline - spare || !!signal?.aborted;
  let opened: Opened | null = null;
  let size = { width: 1280, height: 800 };
  let pageTitle = "";
  const log = (stage: Stage, by: "code" | "agent", t: string, detail?: string, tone?: "fail" | "pass") => emit({ type: "log", stage, by, text: t, detail, tone });
  /** 끝낼 시각에서 spare만큼 남으면 끊기는 신호. 모델이 늦어도 보고서는 냅니다. */
  const within = (spare: number) => AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(Math.max(1, deadline - spare - Date.now()))]);
  const stop = () => { if (signal?.aborted) throw new Error("진단을 멈췄습니다"); };

  let working: Stage = "judge";
  if (llm) {
    let told = 0;
    llm.onWait = () => { if (Date.now() - told > 30_000) { told = Date.now(); log(working, "code", "모델의 분당 사용 한도가 풀리기를 기다립니다", "무료 모델을 쓰고 있어 조금 걸립니다"); } };
  }

  // 1. 열기
  const open = async () => {
    emit({ type: "stage", stage: "open", state: "start" });
    opened = await openPage(target);
    const { page } = opened;
    const p = await call<{ title: string; width: number; height: number }>(page, "pageInfo");
    pageTitle = p.title;
    size = { width: 1280, height: Math.min(p.height, MAX_SHOT) };
    // 화면에 들어와야 나타나는 이미지를 불러오려고 끝까지 한 번 내려갑니다.
    await page.evaluate(`(async () => { for (let y = 0; y < ${size.height}; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } scrollTo(0, 0); })()`);
    await page.waitForTimeout(200);
    const shot = await page.screenshot({ fullPage: true, clip: { x: 0, y: 0, ...size }, type: "jpeg", quality: 62, animations: "disabled", timeout: 15_000 });
    emit({ type: "shot", src: `data:image/jpeg;base64,${shot.toString("base64")}`, ...size });
    emit({ type: "stage", stage: "open", state: "done", note: p.title ? `“${p.title}”` : "제목 없음" });
    return {};
  };

  // 2. 고르고 판정하기: 코드
  const collect = async (): Promise<Partial<S>> => {
    stop();
    emit({ type: "stage", stage: "collect", state: "start" });
    const { page } = opened!;
    const targets = await call<Target[]>(page, "collect", criteria().map((c) => c.id));

    const { stops } = await walkFocus(page, 40, Math.min(Date.now() + 25_000, deadline - 60_000));
    for (const s of stops) {
      const at = await call<Omit<Target, "check" | "outcome" | "reason" | "facts" | "group"> | null>(page, "byRef", s.ref);
      if (at) targets.push({ ...at, check: "focus-visible", outcome: s.visible ? "pass" : "fail", reason: s.visible ? "seen" : "invisible", facts: {}, group: s.visible ? null : "invisible" });
    }

    for (const c of criteria()) {
      const mine = targets.filter((t) => t.check === c.id && !["probe", "widget"].includes(t.outcome));
      if (!mine.length) continue;
      const n = (o: Target["outcome"]) => mine.filter((t) => t.outcome === o).length;
      emit({ type: "targets", check: c.id, rects: mine.slice(0, 60).map((t) => t.rect) });
      log("collect", "code", c.title, [`${mine.length}개 확인`, n("fail") && `실패 ${n("fail")}`, n("ask") && `Agent에게 ${n("ask")}`].filter(Boolean).join(", "), n("fail") ? "fail" : n("ask") ? undefined : "pass");
    }

    const decided = targets.filter((t) => t.outcome === "fail");
    const unknown = targets.filter((t) => t.outcome === "cantTell");
    emit({ type: "stage", stage: "collect", state: "done", note: `요소 ${targets.length}개 확인` });
    return {
      targets,
      issues: toIssues(decided, "code", codeEvidence),
      passes: targets.filter((t) => t.outcome === "pass").map((t) => ({ check: t.check, by: "code" as const })),
      review: unknown.length ? [{ check: "contrast", note: reasonOf("contrast", "unknown-bg").title, places: unknown.slice(0, 20).map(place) }] : [],
    };
  };

  // 3. 닫힌 질문: Agent
  const decide = async ({ targets }: S): Promise<Partial<S>> => {
    stop();
    const pending = Map.groupBy(targets.filter((t) => t.outcome === "ask"), (t) => t.check);
    if (!pending.size) return {};
    emit({ type: "stage", stage: "judge", state: "start" });
    working = "judge";
    const review: Report["review"] = [], passes: S["passes"] = [], issues: Issue[] = [];
    const leave = (rest: Target[], why: string) => { for (const [check, list] of Map.groupBy(rest, (t) => t.check)) review.push({ check, note: why, places: list.map(place) }); };
    const list = [...pending.values()].flatMap((all) => all.slice(0, 16));
    leave([...pending.values()].flatMap((all) => all.slice(16)), "요소가 많아 여기까지만 확인했습니다");
    if (!llm || late(60_000)) leave(list, "눈으로 봐야 하는 항목입니다");
    else try {
      const questions: Question[] = [];
      for (const t of list) questions.push(await question(opened!.page, t));
      const answers = await judge(llm, questions, within(130_000));
      const passed = (i: number) => reasonOf(list[i].check, answers[i]!.choice).outcome === "pass";
      // 실패로 본 것만 모아 한 번 더 묻습니다. 답이 갈리면 문제로 올리지 않고 사람에게 넘깁니다.
      const doubted = list.flatMap((_, i) => (answers[i] && !passed(i) ? [i] : []));
      const second = await judge(llm, doubted.map((i) => questions[i]), within(110_000)).catch((e: Error) => { stop(); console.error("judge again", e.message); return []; });
      const failed: Target[] = [];
      list.forEach((t, i) => {
        const a = answers[i];
        if (!a) return leave([t], "Agent가 답하지 않았습니다");
        const again = second[doubted.indexOf(i)];
        const split = !!again && again.choice !== a.choice;
        log("judge", "agent", `${criterion(t.check).title}: “${t.label}”`, split ? `두 번 물었더니 답이 달라 확인 필요로 남깁니다. ${again.evidence}` : a.evidence, split ? undefined : passed(i) ? "pass" : "fail");
        if (split) leave([t], "Agent의 두 답이 서로 달랐습니다");
        else if (passed(i)) passes.push({ check: t.check, by: "agent" });
        else failed.push({ ...t, reason: a.choice, facts: { ...t.facts, evidence: a.evidence } });
      });
      issues.push(...toIssues(failed, "agent", (t) => String(t.facts.evidence)));
    } catch (e) {
      stop();
      console.error("judge", (e as Error).message);
      leave(list, "모델 응답을 받지 못했습니다");
    }
    emit({ type: "stage", stage: "judge", state: "done", note: llm ? `${passes.length + issues.reduce((n, i) => n + i.targets.length, 0)}개 판정` : "Agent 없이 진행" });
    return { issues, passes, review };
  };

  // 4. 직접 조작하기: 코드가 눌러 보고, 여러 단계는 키보드 Agent가 맡습니다
  const tryOut = async ({ targets }: S): Promise<Partial<S>> => {
    stop();
    emit({ type: "stage", stage: "operate", state: "start" });
    working = "operate";
    const { page } = opened!;
    const issues: Issue[] = [], passes: S["passes"] = [], review: Report["review"] = [];
    const real = "url" in target;
    await opened!.reopen();
    let hits = 0;
    for (const t of targets.filter((x) => x.outcome === "probe").slice(0, 6)) {
      if (late(90_000) || (real && hits >= 3)) break;
      const ref = await call<string | null>(page, "bySelector", t.selector);
      const el = ref && (await byRef(page, ref));
      if (!el) continue;
      const before = await call<string[]>(page, "state");
      await el.click({ timeout: 2_000 }).catch(() => {});
      await page.waitForTimeout(300);
      const now = await call<Observation>(page, "observe", before);
      log("operate", "code", `마우스로 눌러 봄: “${t.label}”`, now.changed ? "화면이 바뀌지만 초점은 받지 못함" : "변화 없음", now.changed ? "fail" : undefined);
      if (now.changed) { hits++; issues.push(...toIssues([{ ...t, outcome: "fail", reason: "not-focusable" }], "code", codeEvidence)); await opened!.reopen(); }
    }

    const shape = new Set<string>();
    const widgets = (await call<Target[]>(page, "widgets")).filter((w) => {
      const key = `${w.html.match(/^<[^>]*?class="([^"]*)"/)?.[1]}|${w.facts.haspopup}|${w.facts.role}`;
      return !shape.has(key) && shape.add(key);
    }).slice(0, real ? 2 : 3);
    for (const w of widgets) {
      if (!llm || late(110_000)) { review.push({ check: "keyboard", note: reasonOf("keyboard", "undecided").title, places: [place(w)] }); continue; }
      log("operate", "agent", `키보드로 조작: “${w.label}”`);
      try {
        const c = await operate(llm, opened!, w, (s) => log("operate", "agent", s), within(90_000));
        log("operate", "agent", `결론: ${reasonOf("keyboard", c.verdict).title || "키보드로 쓸 수 있습니다"}`, c.evidence, c.verdict === "operable" ? "pass" : c.verdict === "undecided" ? undefined : "fail");
        if (c.verdict === "operable") passes.push({ check: "keyboard", by: "agent" });
        else if (c.verdict === "undecided") review.push({ check: "keyboard", note: c.evidence, places: [place(w)] });
        else {
          const culprit = c.culprit && c.culprit !== w.selector ? (await call<Target | null>(page, "byRef", (await call<string | null>(page, "bySelector", c.culprit)) ?? "")) : null;
          const facts = culprit ? { ...w.facts, elementToFix: culprit.html.slice(0, 600) } : w.facts;
          issues.push(...toIssues([{ ...w, outcome: "fail", reason: c.verdict, facts, html: culprit?.html ?? w.html }], "agent", () => korean(c.evidence, `${reasonOf("keyboard", c.verdict).when}.`)));
        }
      } catch (e) {
        stop();
        console.error("operate", (e as Error).message);
        review.push({ check: "keyboard", note: "조작 중에 오류가 나 확인하지 못했습니다", places: [place(w)] });
      }
    }
    emit({ type: "stage", stage: "operate", state: "done", note: issues.length ? `문제 ${issues.length}건` : "문제 없음" });
    return { issues, passes, review };
  };

  // 5. 문장과 수정 코드 쓰기
  const write = async ({ issues, drafts, checked, round }: S): Promise<Partial<S>> => {
    stop();
    const todo = round === 0 ? issues : issues.filter((i) => checked[i.id]?.state === "failed");
    if (round === 0) emit({ type: "stage", stage: "write", state: "start" });
    working = round === 0 ? "write" : "verify";
    const out: Record<string, Draft> = {};
    for (const i of round === 0 ? todo : []) {
      const c = criterion(i.check);
      const s = i.targets[0].facts.suggested;
      out[i.id] = { title: i.reason.title, barrier: c.barrier, howToFix: i.reason.fix, fix: { ...NO_FIX, ...s, ...(i.check === "focus-visible" ? { focusCss: "outline: 3px solid #2249d6; outline-offset: 2px" } : {}) } };
    }
    // 고칠 값을 코드가 계산한 문제는 문장도 기준 문서의 것을 그대로 씁니다. 모델에게는 나머지만 맡깁니다.
    const hard = todo.filter((i) => !i.targets[0].facts.suggested && i.check !== "focus-visible");
    if (llm && hard.length && !late(45_000)) {
      await opened!.reopen();
      const schema = z.object({ reports: z.array(z.object({ id: z.string(), title: z.string(), barrier: z.string(), howToFix: z.string(), html: z.string().nullable(), css: z.string().nullable() })) });
      const batches: Issue[][] = [];
      for (let i = 0; i < Math.min(hard.length, 30); i += 5) batches.push(hard.slice(i, i + 5));
      // 이미지는 한 페이지에서 찍으므로 순서대로, 모델 호출은 함께 보냅니다.
      const asks: { batch: Issue[]; parts: Part[] }[] = [];
      for (const batch of batches) {
        const parts: Part[] = [];
        for (const [n, i] of batch.entries()) {
          const t = i.targets[0], c = criterion(i.check);
          const { needsImage, around, evidence: _e, ...facts } = t.facts;
          parts.push(text([`<issue id="i${n + 1}">`, `항목: ${c.title}`, `사유: ${i.reason.when}`, `근거: ${i.evidence}`, `방향: ${i.reason.fix}`, `요소 이름: ${t.label}`, `같은 문제가 있는 곳: ${i.targets.length}`, `자료: ${JSON.stringify(facts)}`, `HTML: ${t.html}`,
            round > 0 && `앞서 쓴 수정 코드: ${JSON.stringify(drafts[i.id].fix)}`, round > 0 && `다시 검사한 결과: ${checked[i.id].how}`, "</issue>"].filter(Boolean).join("\n")));
          const shot = needsImage ? await crop(opened!.page, t.rect, around ? 60 : 4) : null;
          if (shot) parts.push(text(`i${n + 1}의 화면:`), image(shot));
        }
        asks.push({ batch, parts });
      }
      await Promise.all(asks.map(async ({ batch, parts }) => {
        try {
          const { reports } = await ask(llm, schema, "reports", readSkill("report-writing"), parts, within(25_000));
          for (const r of reports) {
            const i = batch[Number(r.id.replace(/\D/g, "")) - 1];
            if (!i) continue;
            const fix: Fix = { html: r.html?.includes("…") ? null : r.html || null, css: r.css || null, focusCss: null };
            const d = (out[i.id] = { title: korean(r.title, i.reason.title), barrier: korean(r.barrier, criterion(i.check).barrier), howToFix: korean(r.howToFix, i.reason.fix), fix });
            log("write", "agent", d.title, d.howToFix);
          }
        } catch (e) {
          stop();
          console.error("write", (e as Error).message);
        }
      }));
    }
    if (round === 0) emit({ type: "stage", stage: "write", state: "done", note: `${issues.length}건` });
    return { drafts: out, round: round + 1 };
  };

  // 6. 고친 코드를 실제 페이지에 적용해 같은 규칙으로 다시 검사하기
  const verify = async ({ issues, drafts, checked, round }: S): Promise<Partial<S>> => {
    stop();
    if (round === 1) emit({ type: "stage", stage: "verify", state: "start" });
    working = "verify";
    await opened!.reopen();
    const out: Record<string, Verification> = {};
    const say = (i: Issue, v: Verification) => {
      out[i.id] = v;
      if (v.state !== "manual") log("verify", "code", drafts[i.id].title, v.how, v.state === "verified" ? "pass" : "fail");
    };
    const waiting: { i: Issue; q: Question }[] = [];
    for (const i of round === 1 ? issues : issues.filter((x) => checked[x.id]?.state === "failed")) {
      const { fix } = drafts[i.id];
      if (NEEDS_SCRIPT.has(i.reason.code)) { say(i, { state: "manual", how: "스크립트를 고쳐야 해서 자동으로 확인할 수 없습니다. 고친 뒤 다시 진단해 보세요." }); continue; }
      if (!fix.html && !fix.css && !fix.focusCss) { say(i, { state: "manual", how: "적용해 볼 수정 코드가 없습니다." }); continue; }
      if (late(12_000)) { say(i, { state: "manual", how: "시간이 모자라 다시 검사하지 못했습니다." }); continue; }
      const r = await applyFix(opened!, i.check, i.targets[0].selector, fix).catch((e: Error): Verification => {
        stop();
        console.error("verify", i.id, e.message);
        return { state: "manual", how: "다시 검사하는 중에 오류가 났습니다." };
      });
      if ("state" in r) say(i, r); else waiting.push({ i, q: r });
    }
    // 코드로 가릴 수 없는 내용은 고친 화면을 모아 한 번에 묻습니다.
    const verdicts = await settle(llm && !late(15_000) ? llm : null, waiting.map((w) => w.q), within(6_000));
    stop();
    waiting.forEach(({ i }, n) => say(i, verdicts[n]));
    return { checked: out };
  };

  const again = ({ checked, round }: S) => (llm && round < 2 && !late(50_000) && Object.values(checked).some((v) => v.state === "failed") ? "write" : END);

  const graph = new StateGraph(State)
    .addNode("open", open).addNode("collect", collect).addNode("judge", decide)
    .addNode("operate", tryOut).addNode("write", write).addNode("verify", verify)
    .addEdge(START, "open").addEdge("open", "collect").addEdge("collect", "judge").addEdge("judge", "operate").addEdge("operate", "write").addEdge("write", "verify")
    .addConditionalEdges("verify", again, ["write", END])
    .compile();

  try {
    const s = await graph.invoke({}, { signal });
    const rank = { critical: 0, serious: 1, moderate: 2 };
    const findings = s.issues.map((i): Finding => {
      const d = s.drafts[i.id];
      return { id: i.id, check: i.check, reason: i.reason.code, severity: criterion(i.check).severity, by: i.by, evidence: i.evidence, title: d.title, barrier: d.barrier, howToFix: d.howToFix, places: i.targets.slice(0, 30).map(place), html: i.targets[0].html, fix: d.fix, verification: s.checked[i.id] };
    }).sort((a, b) => rank[a.severity] - rank[b.severity] || a.places[0].rect.y - b.places[0].rect.y);
    findings.forEach((f, n) => (f.id = String(n + 1)));
    const failCount = (check: string, by?: string) => s.issues.filter((i) => i.check === check && (!by || i.by === by)).reduce((n, i) => n + i.targets.length, 0);
    const results = criteria().map((c): CriterionResult => ({
      check: c.id, fail: failCount(c.id), pass: s.passes.filter((p) => p.check === c.id).length,
      cantTell: s.review.filter((r) => r.check === c.id).reduce((n, r) => n + r.places.length, 0),
    }));
    const by = (who: "code" | "agent") => s.passes.filter((p) => p.by === who).length + s.issues.filter((i) => i.by === who).reduce((n, i) => n + i.targets.length, 0);
    const report: Report = {
      url: "sample" in target ? `${SAMPLE_ORIGIN}/${target.sample}/` : target.url.href, title: pageTitle, startedAt: new Date(started).toISOString(), seconds: Math.round((Date.now() - started) / 1000),
      usedAgent: !!llm, model: llm?.name ?? null, tokens: llm?.tokens ?? 0, page: size, checks: criteria().map(info), results, findings, review: s.review,
      counts: { codeDecided: by("code"), agentDecided: by("agent") },
    };
    emit({ type: "stage", stage: "verify", state: "done", note: `${findings.filter((f) => f.verification.state === "verified").length}건 통과` });
    emit({ type: "report", report });
    return report;
  } finally {
    await (opened as Opened | null)?.close();
  }
}

const UNSURE: Verification = { state: "manual", how: "코드 검사는 통과했고, 내용은 사람이 확인해야 합니다." };

/** 수정 코드를 적용해 코드로 다시 검사하고 되돌립니다. 내용을 눈으로 봐야 하면 고친 화면을 담은 질문을 돌려줍니다. */
async function applyFix(opened: Opened, check: string, selector: string, fix: Fix): Promise<Verification | Question> {
  const { page } = opened;
  const ref = await call<string | null>(page, "bySelector", selector);
  if (!ref) return { state: "manual", how: "페이지를 다시 열었더니 요소를 찾을 수 없습니다." };
  const applied = await call<{ ok: boolean; why?: string; ref?: string }>(page, "apply", ref, fix);
  if (!applied.ok) return { state: "failed", how: `적용하지 못했습니다. ${applied.why}` };
  try {
    if (check === "focus-visible") {
      // 키보드로 옮겨 온 초점이어야 :focus-visible이 켜집니다.
      await page.keyboard.press("Shift");
      await (await byRef(page, applied.ref!))?.focus();
      return (await focusLooksDifferent(page)) ? { state: "verified", how: "적용한 뒤 초점이 화면에 보입니다." } : { state: "failed", how: "적용해도 초점을 받았을 때 화면이 바뀌지 않습니다." };
    }
    const now = await call<Target | null>(page, "recheck", check, applied.ref);
    if (now?.outcome === "fail") return { state: "failed", how: `적용해도 같은 규칙에 걸립니다. ${codeEvidence(now)}` };
    if (now?.outcome === "probe") return { state: "failed", how: "적용해도 초점을 받지 못합니다." };
    if (now?.outcome === "ask") return await question(page, now);
    return { state: "verified", how: "적용한 뒤 같은 규칙을 통과했습니다." };
  } finally {
    await page.evaluate("window.__undo && window.__undo()").catch(() => {});
  }
}

async function settle(llm: Llm | null, questions: Question[], signal?: AbortSignal): Promise<Verification[]> {
  if (!llm || !questions.length) return questions.map(() => UNSURE);
  const answers = await judge(llm, questions, signal).catch((e: Error) => { console.error("settle", e.message); return []; });
  return questions.map((q, i) => {
    const a = answers[i];
    if (!a) return UNSURE;
    return reasonOf(q.check, a.choice).outcome === "pass" ? { state: "verified", how: `적용한 뒤 Agent가 통과로 봤습니다. ${a.evidence}` } : { state: "failed", how: `적용한 뒤에도 Agent가 실패로 봤습니다. ${a.evidence}` };
  });
}

/** 수정 코드 하나를 끝까지 확인합니다. 후속 대화의 도구가 씁니다. */
export async function tryFix(opened: Opened, llm: Llm | null, check: string, selector: string, fix: Fix, signal?: AbortSignal): Promise<Verification> {
  const r = await applyFix(opened, check, selector, fix);
  return "state" in r ? r : (await settle(llm, [r], signal))[0];
}
