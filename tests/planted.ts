/** ACME 마켓에 일부러 심은 문제 21가지. 항목/사유/판정한 쪽입니다. 개선판에는 하나도 없어야 합니다. */
export const PLANTED = {
  code: ["zoom/blocked", "control-name/empty", "keyboard/not-focusable", "image-alt/missing", "image-alt/placeholder", "page-lang/mismatch", "focus-visible/invisible", "contrast/low", "label-in-name/mismatch", "target-size/small", "color-link/color-only"],
  agent: ["image-alt/describes-look", "image-alt/omits-text", "image-alt/contradicts", "image-alt/hidden-info", "keyboard/mouse-only", "keyboard/cannot-close", "table-header/data-without-headers", "form-label/placeholder-only", "page-title/generic", "link-purpose/unclear"],
};
export const keys = (findings: { check: string; reason: string }[]) => findings.map((f) => `${f.check}/${f.reason}`).sort();
