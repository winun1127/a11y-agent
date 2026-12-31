import { chat, chatInput, type ChatEvent } from "@/agent/chat";
import { connect } from "@/agent/model";
import { parseTarget } from "@/lib/guard";
import { reserve } from "@/lib/quota";
import { ndjson, oidc, sameSite } from "@/lib/stream";
import { SAMPLES, type SampleId } from "@/lib/types";

export const maxDuration = 120;

export async function POST(request: Request) {
  if (!sameSite(request)) return Response.json({ message: "이 데모 화면에서만 쓸 수 있습니다" }, { status: 403 });
  const input = chatInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return Response.json({ message: "보낸 내용의 형식이 맞지 않습니다" }, { status: 400 });
  let target: { sample: SampleId } | { url: URL } | null = null;
  try {
    const { sample, url } = input.data.target ?? {};
    if (input.data.target) target = sample && Object.hasOwn(SAMPLES, sample) ? { sample: sample as SampleId } : { url: parseTarget(url ?? "") };
  } catch (e) {
    return Response.json({ message: (e as Error).message }, { status: 400 });
  }
  const llm = connect(oidc(request));
  if (!llm) return Response.json({ message: "Agent가 연결되어 있지 않아 대화할 수 없습니다" }, { status: 503 });
  const seat = await reserve(request.headers, "chats");
  if (seat !== "ok") return Response.json({ message: seat === "off" ? "Agent를 잠시 쓸 수 없습니다" : "오늘 나눌 수 있는 대화를 모두 썼습니다. 내일 다시 이용해 주세요" }, { status: 429 });
  return ndjson<ChatEvent>(request, async (emit, signal) => {
    try {
      await chat(input.data, target, llm, emit, signal);
    } catch (e) {
      if (signal.aborted) return;
      console.error("chat", e);
      emit({ type: "error", message: "답을 만드는 중에 오류가 났습니다. 다시 물어봐 주세요" });
    }
  });
}
