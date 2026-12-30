import { audit } from "@/agent/graph";
import { connect } from "@/agent/model";
import { parseTarget, resolvePublic } from "@/lib/guard";
import { reserve } from "@/lib/quota";
import { ndjson, oidc, sameSite } from "@/lib/stream";
import { SAMPLES, type AuditEvent, type SampleId } from "@/lib/types";

export const maxDuration = 300;

export async function POST(request: Request) {
  if (!sameSite(request)) return Response.json({ message: "이 데모 화면에서만 쓸 수 있습니다" }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { url?: unknown; sample?: unknown } | null;
  let target: { sample: SampleId } | { url: URL };
  try {
    if (typeof body?.sample === "string" && Object.hasOwn(SAMPLES, body.sample)) target = { sample: body.sample as SampleId };
    else if (typeof body?.url === "string" && body.url.length < 2000) {
      const url = parseTarget(body.url);
      // 개발 환경은 회사 프록시 뒤일 수 있어 이름 풀이를 프록시에 맡깁니다.
      if (process.env.VERCEL) await resolvePublic(url.hostname).catch(() => { throw new Error("그런 주소를 찾지 못했거나 공개된 주소가 아닙니다"); });
      target = { url };
    } else throw new Error("진단할 주소를 입력해 주세요");
  } catch (e) {
    return Response.json({ message: (e as Error).message }, { status: 400 });
  }

  return ndjson<AuditEvent>(request, async (emit, signal) => {
    let llm = connect(oidc(request));
    if (llm) {
      const seat = await reserve(request.headers, "runs");
      if (seat !== "ok") {
        llm = null;
        emit({ type: "notice", text: seat === "visitor" ? "오늘 쓸 수 있는 Agent 진단을 모두 썼습니다. 코드 검사만 진행합니다." : seat === "day" ? "오늘 준비한 Agent 사용량이 모두 소진되었습니다. 코드 검사만 진행합니다." : "Agent를 잠시 쓸 수 없어 코드 검사만 진행합니다." });
      }
    } else emit({ type: "notice", text: "Agent가 연결되어 있지 않아 코드 검사만 진행합니다." });
    try {
      await audit({ target, llm, emit, signal, deadline: Date.now() + 240_000 });
    } catch (e) {
      if (signal.aborted) return;
      console.error("audit", e);
      const known = /[가-힣]/.test((e as Error).message);
      emit({ type: "error", message: known ? (e as Error).message : "진단하는 중에 오류가 났습니다. 잠시 뒤 다시 시도해 주세요" });
    }
  });
}
