/** 한 줄에 하나씩 오는 JSON을 읽습니다. 오류 응답이면 서버가 보낸 문장으로 던집니다. */
export async function* readStream<E>(url: string, body: unknown, signal: AbortSignal): AsyncGenerator<E> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  if (!res.ok || !res.body) throw new Error((await res.json().catch(() => null))?.message ?? "서버에 연결하지 못했습니다");
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const lines = (rest + value).split("\n");
    rest = lines.pop()!;
    for (const l of lines) if (l) yield JSON.parse(l) as E;
  }
  if (rest) yield JSON.parse(rest) as E;
}
