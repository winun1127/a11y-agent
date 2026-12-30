// 배선을 확인하는 가짜 모델 서버. 샘플 쇼핑몰에 맞춘 정해진 답만 하며, 진단 품질을 보여 주지 않습니다.
import http from "node:http";

type Msg = { role: string; content: unknown; tool_calls?: { function: { name: string; arguments: string } }[] };
const textOf = (m: Msg) => (typeof m.content === "string" ? m.content : (m.content as { text?: string }[]).map((p) => p.text ?? "").join("\n"));

function answers(prompt: string) {
  const out = [];
  for (const [, id, body] of prompt.matchAll(/<element id="(e\d+)">\n([\s\S]*?)<\/element>/g)) {
    const f = JSON.parse(body.split("\nHTML:")[0]);
    const pick = (): string => {
      if ("alt" in f) return f.alt === "돋보기" ? "describes-look" : f.alt === "겨울 이벤트 배너" ? "omits-text" : f.alt === "유리 텀블러" ? "contradicts" : f.alt === "" || f.alt === null ? (/size/.test(f.src) ? "hidden-info" : "decorative") : "equivalent";
      if ("rows" in f) return "data-without-headers";
      if ("title" in f) return f.title === "index" ? "generic" : "descriptive";
      if ("linkText" in f) return f.sameBlockText ? "clear" : "unclear";
      return f.placeholder ? "placeholder-only" : "adjacent";
    };
    out.push({ id, evidence: "가짜 모델의 근거", choice: pick() });
  }
  return { answers: out };
}
function reports(prompt: string) {
  return { reports: [...prompt.matchAll(/<issue id="(i\d+)">([\s\S]*?)<\/issue>/g)].map(([, id, body]) => {
    const html = /\nHTML: ([\s\S]*?)\n(?:앞서|$)/.exec(body + "\n")![1].trim();
    const fixed = html.startsWith("<img") ? html.replace(/ alt="[^"]*"/, "").replace("<img", '<img alt="검증용 대체 텍스트"') : html.startsWith("<table") ? html.replace(/<td class="head">(.*?)<\/td>/g, '<th scope="col" class="head">$1</th>') : html.startsWith("<title") ? "<title>ACME 마켓</title>" : html.startsWith("<a") ? html.replace("<a", '<a aria-label="장바구니"') : html;
    return { id, title: `가짜 모델이 쓴 제목 ${id}`, barrier: "가짜 모델이 쓴 설명입니다.", howToFix: "가짜 모델이 쓴 방법입니다.", html: fixed, css: null, focusCss: null };
  }) };
}
/** 위젯마다 결론부터 내 보고(거절되어야 함), 실험한 뒤 다시 냅니다. */
function keyboard(messages: Msg[]) {
  const n = messages.filter((m) => m.role === "assistant").length;
  const dialog = textOf(messages.find((m) => m.role === "user")!).includes("쿠폰");
  const conclude = { name: "conclude", args: { verdict: dialog ? "cannot-close" : "mouse-only", evidence: "가짜 모델의 결론", culpritRef: null } };
  const press = (key: string) => ({ name: "press", args: { key } });
  const steps = [conclude, { name: "click", args: {} }, { name: "reset", args: {} }, { name: "focus", args: {} }, press("Enter"), ...(dialog ? [press("Escape"), press("Tab")] : [press("Space")]), conclude];
  return steps[n];
}

export function startFakeModel(port = 0): Promise<{ url: string; close: () => void; calls: () => number }> {
  let calls = 0;
  const server = http.createServer(async (req, res) => {
    let raw = "";
    for await (const c of req) raw += c;
    const body = JSON.parse(raw) as { messages: Msg[]; response_format?: { json_schema: { name: string } }; stream?: boolean; tools?: { function: { name: string } }[] };
    calls++;
    const prompt = textOf(body.messages.at(-1)!);
    const kind = body.response_format?.json_schema.name;
    let content: string | null = null, tool: { name: string; args: unknown } | undefined;
    if (kind === "answers") content = JSON.stringify(answers(prompt));
    else if (kind === "reports") content = JSON.stringify(reports(prompt));
    else if (body.tools?.some((t) => t.function.name === "conclude")) { tool = keyboard(body.messages); content = tool ? null : "끝"; }
    else content = body.messages.some((m) => m.role === "tool") ? `시험한 결과입니다. ${prompt}` : null, tool = content ? undefined : { name: "test_fix", args: { findingId: "1", html: null, css: "color: #888888", focusCss: null } };
    const message = { role: "assistant", content, ...(tool ? { tool_calls: [{ index: 0, id: `c${calls}`, type: "function", function: { name: tool.name, arguments: JSON.stringify(tool.args) } }] } : {}) };
    const base = { id: `m${calls}`, created: 1, model: "fake", usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } };
    if (body.stream) {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.end(`data: ${JSON.stringify({ ...base, usage: null, object: "chat.completion.chunk", choices: [{ index: 0, delta: message, finish_reason: tool ? "tool_calls" : "stop" }] })}\n\ndata: [DONE]\n\n`);
    } else {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ...base, object: "chat.completion", choices: [{ index: 0, message, finish_reason: tool ? "tool_calls" : "stop" }] }));
    }
  });
  return new Promise((ok) => server.listen(port, "127.0.0.1", () => ok({ url: `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`, close: () => server.close(), calls: () => calls })));
}
if (process.argv[1]?.endsWith("fake-model.ts")) console.log((await startFakeModel(4010)).url);
