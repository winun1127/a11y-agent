/** 서버와 화면이 함께 쓰는 타입. 이 파일은 서버 전용 모듈을 가져오지 않습니다. */
export type Outcome = "fail" | "pass" | "cantTell";
export type Severity = "critical" | "serious" | "moderate";
export type Rect = { x: number; y: number; w: number; h: number };

export type CheckInfo = {
  id: string;
  title: string;
  wcag: string;
  level: string;
  principle: string;
  kwcag: string;
  severity: Severity;
  affects: string[];
  understanding: string;
};

export type Fix = { html: string | null; css: string | null; focusCss: string | null };
export type Verification =
  | { state: "verified"; how: string }
  | { state: "failed"; how: string }
  | { state: "manual"; how: string };

export type Place = { ref: string; selector: string; rect: Rect; label: string };

export type Finding = {
  id: string;
  check: string;
  reason: string;
  severity: Severity;
  /** 누가 판정했는가 */
  by: "code" | "agent";
  /** 판정 근거. 측정값이나 Agent가 본 것 */
  evidence: string;
  title: string;
  barrier: string;
  howToFix: string;
  places: Place[];
  html: string;
  fix: Fix;
  verification: Verification;
};

export type CriterionResult = { check: string; pass: number; fail: number; cantTell: number };

export type Report = {
  url: string;
  title: string;
  startedAt: string;
  seconds: number;
  usedAgent: boolean;
  model: string | null;
  tokens: number;
  page: { width: number; height: number };
  checks: CheckInfo[];
  results: CriterionResult[];
  findings: Finding[];
  /** 결론을 내지 못해 사람이 봐야 하는 것 */
  review: { check: string; note: string; places: Place[] }[];
  counts: { codeDecided: number; agentDecided: number };
};

export type Stage = "open" | "collect" | "judge" | "operate" | "write" | "verify";

export type AuditEvent =
  | { type: "stage"; stage: Stage; state: "start" | "done"; note?: string }
  | { type: "shot"; src: string; width: number; height: number }
  | { type: "targets"; check: string; rects: Rect[] }
  | { type: "log"; stage: Stage; by: "code" | "agent"; text: string; detail?: string; tone?: "fail" | "pass" }
  | { type: "report"; report: Report }
  | { type: "notice"; text: string }
  | { type: "error"; message: string };

export type Quota = { runsLeft: number; runsPerDay: number; mineLeft: number; agent: boolean };

export const SEVERITY: Record<Severity, string> = { critical: "쓸 수 없음", serious: "크게 불편", moderate: "불편" };
export const OUTCOME: Record<Outcome, string> = { fail: "실패", pass: "통과", cantTell: "확인 필요" };

export const SAMPLES = {
  "acme-shop": { name: "ACME 마켓", note: "일부러 문제를 심어 둔 가상의 쇼핑몰" },
  "acme-shop-fixed": { name: "ACME 마켓 개선판", note: "같은 화면에서 문제를 모두 고친 판" },
} as const;
export type SampleId = keyof typeof SAMPLES;
