/** 한 줄에 JSON 하나씩 흘려보내는 응답. 방문자가 창을 닫으면 signal이 꺼집니다. */
export function ndjson<E>(request: Request, run: (emit: (e: E) => void, signal: AbortSignal) => Promise<void>): Response {
  const stop = new AbortController();
  request.signal.addEventListener("abort", () => stop.abort());
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      let open = true;
      const emit = (e: E) => { if (open) try { controller.enqueue(encoder.encode(JSON.stringify(e) + "\n")); } catch { open = false; stop.abort(); } };
      try { await run(emit, stop.signal); } finally { if (open) try { controller.close(); } catch {} }
    },
    cancel() { stop.abort(); },
  });
  return new Response(body, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" } });
}
export const sameSite = (r: Request) => { const s = r.headers.get("sec-fetch-site"); return !s || s === "same-origin" || s === "none"; };
export const oidc = (r: Request) => r.headers.get("x-vercel-oidc-token");
