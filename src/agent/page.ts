import type { ElementHandle, Page } from "playwright-core";
import type { Fix, Rect } from "@/lib/types";

/** 화면 안의 검사 엔진(src/inpage/engine.js)이 돌려주는 검사 대상 */
export type Target = {
  ref: string;
  check: string;
  outcome: "fail" | "pass" | "cantTell" | "ask" | "probe" | "widget";
  reason: string;
  facts: Record<string, unknown> & { suggested?: Partial<Fix>; needsImage?: boolean; around?: boolean };
  group: string | null;
  selector: string;
  html: string;
  rect: Rect;
  label: string;
};
export type Seen = { ref: string; tag: string; role: string | null; name: string; focusable: boolean };
export type Observation = { changed: boolean; added: number; removed: number; state: string[]; focus: { ref: string; tag: string; name: string; inside: boolean } | null };

/** 브라우저 안의 함수를 부릅니다. 번들러가 함수 본문을 바꾸지 않도록 문자열로 넘깁니다. */
export const call = <T>(page: Page, fn: string, ...args: unknown[]) =>
  page.evaluate(`window.__a11y.${fn}(...${JSON.stringify(args)})`) as Promise<T>;

export const byRef = async (page: Page, ref: string) => (await page.evaluateHandle(`window.__a11y.get(${JSON.stringify(ref)})`)).asElement() as ElementHandle<HTMLElement> | null;

/** 요소 주변을 잘라 찍습니다. 화면에서 사라졌거나 찍을 수 없으면 null */
export async function crop(page: Page, rect: Rect, pad = 0): Promise<Buffer | null> {
  const clip = { x: Math.max(0, rect.x - pad), y: Math.max(0, rect.y - pad), width: Math.min(rect.w + pad * 2, 1280), height: Math.min(rect.h + pad * 2, 1200) };
  if (clip.width < 4 || clip.height < 4) return null;
  return page.screenshot({ clip, fullPage: true, type: "jpeg", quality: 70, animations: "disabled", timeout: 5_000 }).catch(() => null);
}

type FocusStop = { ref: string; visible: boolean };

/** 초점이 있을 때와 없을 때 같은 자리를 찍어 비교합니다. */
export async function focusLooksDifferent(page: Page): Promise<boolean | null> {
  const box = (await page.evaluate(`(() => { const e = document.activeElement; if (!e || e === document.body) return null; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, typing: e.matches("input:not([type=checkbox],[type=radio],[type=button],[type=submit],[type=range]),textarea,[contenteditable=true]") }; })()`)) as { x: number; y: number; w: number; h: number; typing: boolean } | null;
  if (!box || box.w < 1 || box.h < 1 || box.x + box.w <= 0 || box.y + box.h <= 0 || box.x >= 1280 || box.y >= 800) return null;
  if (box.typing) return true;
  const pad = 8;
  const x = Math.max(0, box.x - pad), y = Math.max(0, box.y - pad);
  const clip = { x, y, width: Math.min(box.w + pad * 2, 1280 - x), height: Math.min(box.h + pad * 2, 800 - y) };
  if (clip.width < 2 || clip.height < 2) return null;
  const shot = () => page.screenshot({ clip, animations: "disabled", timeout: 5_000 });
  const on = await shot();
  await page.evaluate("window.__last = document.activeElement; window.__last.blur()");
  const off = await shot();
  return !on.equals(off);
}

/** Tab으로 처음부터 돌며 초점 표시를 확인합니다. */
export async function walkFocus(page: Page, limit: number, until: number): Promise<{ stops: FocusStop[] }> {
  const stops: FocusStop[] = [];
  await page.evaluate("window.scrollTo(0, 0); document.activeElement?.blur()");
  const seen = new Set<string>();
  for (let i = 0; i < limit && Date.now() < until; i++) {
    await page.keyboard.press("Tab");
    const ref = (await page.evaluate("document.activeElement && document.activeElement !== document.body ? window.__a11y.ref(document.activeElement) : null")) as string | null;
    if (!ref || seen.has(ref)) break;
    seen.add(ref);
    const visible = await focusLooksDifferent(page).catch(() => null);
    if (visible !== null) stops.push({ ref, visible });
  }
  await page.evaluate("document.activeElement?.blur(); window.scrollTo(0, 0)");
  return { stops };
}
