import type { SampleId } from "./types";

export type Target = { sample: SampleId } | { url: string };

const ASKS = /(진단|검사|점검)\s*(을|를)?\s*(다시\s*)?(해|하[자여기]|부탁|시작|[.!?]?\s*$)/;
/** 주소 바로 뒤에 붙여 쓴 조사. 한글이 든 주소 자체는 건드리지 않습니다. */
const PARTICLE = /(?<=[!-~])(에서|으로|을|를|은|는|이|가|의|에|로|도|좀)$/;

export function findUrl(text: string): string | null {
  for (const raw of text.split(/\s+/)) {
    const word = raw.replace(/^[“"'(<[]+/, "").replace(/[”"')>\],.!?]+$/, "").replace(PARTICLE, "");
    if (/^https?:\/\/[^\s/]+/i.test(word) || /^(?!.*@)([a-z0-9-]+\.)+[a-z]{2,}(:\d+)?([/?#]\S*)?$/i.test(word)) return word;
  }
  return null;
}

/** 새로 진단할 페이지를 말했으면 그 대상을, 아니면 null을 돌려줍니다. last는 이 대화에서 마지막으로 진단한 대상입니다. */
export function readTarget(text: string, last: Target | null): Target | null {
  const url = findUrl(text);
  const asks = ASKS.test(text);
  if (url && (!last || asks || /^https?:/i.test(url) && !("url" in last && last.url === url))) return { url };
  if (!asks) return null;
  if (/acme/i.test(text)) return { sample: /고친|수정한|개선/.test(text) ? "acme-shop-fixed" : "acme-shop" };
  return /다시/.test(text) ? last : null;
}
