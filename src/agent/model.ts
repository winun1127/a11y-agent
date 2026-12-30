import type { AIMessage } from "@langchain/core/messages";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { ChatOpenAI } from "@langchain/openai";
import type { z } from "zod";

export type Llm = { chat: ChatOpenAI; name: string; tokens: number };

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
    const model = process.env.GATEWAY_MODEL ?? "alibaba/qwen3.7-flash";
    return { name: model, tokens: 0, chat: new ChatOpenAI({ ...common, apiKey: gateway, model, configuration: { baseURL: "https://ai-gateway.vercel.sh/v1" }, modelKwargs: { reasoning: { effort: "low" } } }) };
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
      const out = (await runner.invoke([new SystemMessage(system), new HumanMessage({ content: parts as never })], { signal })) as { raw: unknown; parsed: unknown };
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
