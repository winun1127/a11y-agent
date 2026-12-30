import type { AIMessage } from "@langchain/core/messages";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { ChatOpenAI } from "@langchain/openai";
import type { z } from "zod";

export type Llm = { chat: ChatOpenAI; name: string; tokens: number; /** 모델의 분당 한도에 걸려 기다릴 때 불립니다 */ onWait?: () => void };

const pause = (ms: number, signal?: AbortSignal | null) => new Promise<void>((ok, no) => {
  if (signal?.aborted) return no(signal.reason);
  const t = setTimeout(ok, ms);
  signal?.addEventListener("abort", () => { clearTimeout(t); no(signal.reason); }, { once: true });
});

/** 무료 모델은 분당 요청 수가 적고 가끔 답을 끝내지 못합니다. 한도에 걸리거나 멈추면 다음 모델로 넘기고, 모두 걸리면 풀릴 때까지 기다립니다. */
const RETRY_MS = 10_000;
const STUCK_MS = 45_000;
const blockedUntil = new Map<string, number>();
export const takeTurns = (models: string[], onWait: () => void, send: typeof fetch = fetch, stuckMs = STUCK_MS): typeof fetch => async (url, init) => {
  const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
  for (;;) {
    const model = models.find((m) => (blockedUntil.get(m) ?? 0) <= Date.now());
    if (!model) {
      onWait();
      await pause(Math.min(...models.map((m) => blockedUntil.get(m)!)) - Date.now(), init?.signal);
      continue;
    }
    const headers = new Headers(init?.headers);
    headers.delete("content-length");
    const slow = AbortSignal.timeout(stuckMs);
    try {
      const res = await send(url, { ...init, headers, body: JSON.stringify({ ...body, model }), signal: init?.signal ? AbortSignal.any([init.signal, slow]) : slow });
      if (res.status !== 429) return body.stream ? res : new Response(await res.text(), { status: res.status, headers: { "content-type": res.headers.get("content-type") ?? "application/json" } });
      await res.body?.cancel();
    } catch (e) {
      if (!slow.aborted || init?.signal?.aborted) throw e;
    }
    blockedUntil.set(model, Date.now() + RETRY_MS);
  }
};

/**
 * 모델 연결. OPENAI_API_KEY가 있으면 OpenAI를, 없으면 Vercel AI Gateway를 배포 자체의 신원(OIDC)으로 씁니다.
 * 둘 다 없으면 null이고, 진단은 코드 판정만으로 끝까지 돕니다.
 */
export function connect(oidcToken: string | null): Llm | null {
  const openai = process.env.OPENAI_API_KEY;
  const common = { maxRetries: 2, timeout: 60_000 };
  if (openai) {
    const model = process.env.OPENAI_MODEL ?? "gpt-6-luna";
    const baseURL = process.env.OPENAI_BASE_URL;
    return { name: model, tokens: 0, chat: new ChatOpenAI({ ...common, apiKey: openai, model, ...(baseURL ? { configuration: { baseURL } } : { useResponsesApi: true, reasoning: { effort: "low" as const } }) }) };
  }
  const gateway = process.env.AI_GATEWAY_API_KEY ?? oidcToken;
  if (gateway) {
    const models = (process.env.GATEWAY_MODEL ?? "alibaba/qwen3.7-flash,alibaba/qwen3.6-35b-a3b").split(",").map((m) => m.trim());
    const llm: Llm = {
      name: models[0], tokens: 0,
      chat: new ChatOpenAI({ ...common, timeout: 200_000, apiKey: gateway, model: models[0], temperature: 0, maxTokens: 8_000, configuration: { baseURL: "https://ai-gateway.vercel.sh/v1", fetch: takeTurns(models, () => llm.onWait?.()) }, modelKwargs: { reasoning: { effort: "low" } } }),
    };
    return llm;
  }
  return null;
}

export const countTokens = (llm: Llm, messages: unknown[]) => {
  for (const m of messages) llm.tokens += (m as AIMessage).usage_metadata?.total_tokens ?? 0;
};

export type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export const text = (t: string): Part => ({ type: "text", text: t });
export const image = (jpeg: Buffer): Part => ({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${jpeg.toString("base64")}` } });

/** 정해진 형식의 답을 받습니다. 형식이 어긋나면 한 번 더 묻습니다. */
export async function ask<S extends z.ZodType>(llm: Llm, schema: S, name: string, system: string, parts: Part[], signal?: AbortSignal): Promise<z.infer<S>> {
  const runner = llm.chat.withStructuredOutput(schema as never, { name, method: "jsonSchema", includeRaw: true });
  let last: unknown;
  for (let i = 0; i < 2; i++) {
    try {
      const out = (await runner.invoke([new SystemMessage(system), new HumanMessage({ content: parts as never })], { signal, tags: ["nostream"] })) as { raw: unknown; parsed: unknown };
      countTokens(llm, [out.raw]);
      const checked = schema.safeParse(out.parsed);
      if (checked.success) return checked.data;
      last = checked.error;
    } catch (e) {
      if (signal?.aborted) throw e;
      last = e;
    }
  }
  throw last instanceof Error ? last : new Error("모델이 형식에 맞는 답을 주지 않았습니다");
}

/** 작은 모델의 문장을 다듬습니다. 한자나 가나가 섞이면 기준 문서의 문장으로 바꾸고, 자주 틀리는 낱말과 내부 번호를 고칩니다. */
export const korean = (s: string, fallback: string) =>
  /[\u3040-\u30ff\u3400-\u9fff]/.test(s) || !/[가-힣]/.test(s) ? fallback
    : s.trim().replace(/화면 ?(독독|독백|독낭|낭낭|독해|독|낭)기/g, "화면낭독기").replace(/ ?\(e\d+\)/g, "");
