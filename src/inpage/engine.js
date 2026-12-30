// 브라우저 안에서 도는 검사 코드. axe-core가 먼저 주입되어 있어야 합니다.
// 접근 가능한 이름과 색 계산은 axe-core의 공개 함수를 쓰고, 무엇을 고르고 어떻게 판정할지는 여기서 정합니다.
(() => {
  const refs = new Map();
  const byEl = new WeakMap();
  const D = axe.commons.dom;
  const C = axe.commons.color;
  const T = axe.commons.text;

  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();
  const cut = (s, n) => (s.length > n ? s.slice(0, n) + "…" : s);
  const norm = (s) => clean(s).toLowerCase().replace(/[\p{P}\p{S}\s]/gu, "");
  const all = (sel) => [...document.querySelectorAll(sel)];
  const safe = (f, fallback) => { try { return f(); } catch { return fallback; } };

  /** 요소가 바뀌거나 새로 생긴 뒤에는 axe의 가상 트리를 다시 만들어야 합니다. */
  const refresh = () => { safe(() => axe.teardown()); axe.setup(document.documentElement); };

  const ref = (el) => {
    let r = byEl.get(el);
    if (!r) { r = "e" + (refs.size + 1); byEl.set(el, r); refs.set(r, el); }
    return r;
  };

  const seen = (el) => {
    if (!safe(() => D.isVisibleOnScreen(el), false)) return false;
    const r = el.getBoundingClientRect();
    return r.width >= 1 && r.height >= 1;
  };
  const read = (el) => safe(() => D.isVisibleToScreenReaders(el), true);
  const name = (el) => clean(safe(() => T.accessibleText(el), ""));
  const visibleText = (el) => clean(safe(() => T.visible(el, true), el.innerText));

  const selector = (el) => {
    if (el === document.documentElement) return "html";
    const parts = [];
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      if (e.id && document.querySelectorAll("#" + CSS.escape(e.id)).length === 1) { parts.unshift("#" + CSS.escape(e.id)); break; }
      const same = e.parentElement ? [...e.parentElement.children].filter((c) => c.localName === e.localName) : [e];
      parts.unshift(e.localName + (same.length > 1 ? `:nth-of-type(${same.indexOf(e) + 1})` : ""));
    }
    return parts.join(" > ");
  };
  const rect = (el) => {
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x + scrollX), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height) };
  };
  const openTag = (el) => el.cloneNode(false).outerHTML.replace(/<\/[^>]+>$/, "");
  const PAGE_LEVEL = new Set(["html", "body", "head"]);
  const html = (el) => (PAGE_LEVEL.has(el.localName) ? openTag(el) : cut(el.outerHTML.replace(/ style=""/g, "").replace(/\n\s*/g, "\n"), 2400));

  const label = (el) => {
    if (PAGE_LEVEL.has(el.localName)) return "페이지 전체";
    if (el.localName === "title") return clean(document.title) || "제목 없음";
    if (el.localName === "meta") return "viewport 설정";
    if (el.localName === "table") return clean(el.caption?.innerText) || `표 (${cut(clean(el.rows[0]?.innerText), 30)})`;
    const file = (el.currentSrc || el.getAttribute("src") || "").split("/").pop().split("?")[0];
    return cut(name(el) || visibleText(el) || el.getAttribute("placeholder") || (el.localName === "img" && !file.startsWith("data:") && file) || `<${el.localName}>`, 60);
  };

  const target = (check, el, outcome, reason, facts = {}, group) => ({
    ref: ref(el), check, outcome, reason, facts, group: group ?? null,
    selector: selector(el), html: html(el), rect: rect(el),
    label: label(el),
  });

  const FOCUSABLE = "a[href],button,input:not([type=hidden]),select,textarea,summary,iframe,[tabindex],[contenteditable=true],audio[controls],video[controls]";
  const CONTROL = "a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=tab],[role=menuitem],[role=checkbox],[role=radio],[role=switch],[role=option],[role=combobox]";

  const checks = {
    "image-alt"() {
      const out = [];
      const dup = new Map();
      for (const el of all("img,[role=img],svg,input[type=image]")) {
        if (!seen(el) || el.parentElement?.closest("svg,[role=img]")) continue;
        if (!read(el) && !(el.localName === "img" && el.getAttribute("alt") === "")) continue;
        const host = el.closest("a[href],button,[role=button],[role=link]");
        const n = name(el);
        const isSvg = el.localName === "svg";
        // 이름 없는 SVG는 HTML에서 보통 장식입니다. 컨트롤 안이라면 control-name이 맡습니다.
        if (isSvg && !n) continue;
        const alt = el.getAttribute("alt");
        const src = el.currentSrc || el.getAttribute("src") || "";
        const facts = { alt: alt ?? (n || null), src: cut(src.split("/").pop() || "", 80), inControl: host ? (name(host) || "이름 없음") : null };
        if (!n && alt === null) {
          if (host && !name(host)) continue;
          out.push(target("image-alt", el, "fail", "missing", { ...facts, needsImage: true }));
          continue;
        }
        const file = /\.(png|jpe?g|gif|svg|webp|avif)$/i.test(n) || (n && norm(n) === norm(facts.src.replace(/\.\w+$/, "")) && /[\d_-]/.test(n));
        const generic = /^(이미지|사진|그림|아이콘|image|img|photo|picture|icon|untitled|alt)\d*$/i.test(norm(n));
        if (file || generic) { out.push(target("image-alt", el, "fail", "placeholder", { ...facts, needsImage: true })); continue; }
        const r = el.getBoundingClientRect();
        if (!n && r.width * r.height < 900) continue;
        const key = src + "|" + n;
        if (src && dup.has(key)) { dup.get(key).facts.repeats = (dup.get(key).facts.repeats || 1) + 1; continue; }
        const box = el.closest("li,article,figure,section,td,a,p,div");
        const t = target("image-alt", el, "ask", "", { ...facts, nearby: cut(clean(box?.innerText), 240), needsImage: true });
        if (src) dup.set(key, t);
        out.push(t);
      }
      return out;
    },

    contrast() {
      const out = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const done = new Set();
      while (walker.nextNode()) {
        const el = walker.currentNode.parentElement;
        if (!el || done.has(el) || !/[\p{L}\p{N}]/u.test(walker.currentNode.data)) continue;
        done.add(el);
        if (/^(script|style|noscript|option|title)$/.test(el.localName) || !seen(el)) continue;
        if (el.closest(":disabled,[aria-disabled=true]")) continue;
        const cs = getComputedStyle(el);
        const px = parseFloat(cs.fontSize);
        const large = px >= 24 || (px >= 18.66 && Number(cs.fontWeight) >= 700);
        const need = large ? 3 : 4.5;
        const bg = safe(() => C.getBackgroundColor(el, []), null);
        if (!bg) { out.push(target("contrast", el, "cantTell", "unknown-bg", { need }, "unknown-bg")); continue; }
        const fg = safe(() => C.getForegroundColor(el, false, bg), null);
        if (!fg) continue;
        const ratio = Math.floor(C.getContrast(bg, fg) * 100) / 100;
        if (ratio >= need) { out.push(target("contrast", el, "pass", "enough", {})); continue; }
        out.push(target("contrast", el, "fail", "low",
          { color: fg.toHexString(), background: bg.toHexString(), ratio, need, suggested: { css: `color: ${nearest(fg, bg, need)}` } },
          `${fg.toHexString()}|${bg.toHexString()}|${need}`));
      }
      return out;
    },

    "color-link"() {
      const out = [];
      for (const a of all("p a[href],li a[href],td a[href],dd a[href]")) {
        if (!seen(a) || !visibleText(a)) continue;
        const block = a.closest("p,li,td,dd");
        const around = [...block.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join("");
        if (norm(around).length < 4) continue;
        const s = getComputedStyle(a), p = getComputedStyle(block);
        const marked = s.textDecorationLine.includes("underline") || parseFloat(s.borderBottomWidth) > 0 || s.fontWeight !== p.fontWeight
          || s.backgroundColor !== p.backgroundColor && !/rgba\(0, 0, 0, 0\)/.test(s.backgroundColor) || a.querySelector("img,svg");
        const mk = (v) => { const c = new C.Color(); c.parseString(v); return c; };
        const ratio = safe(() => Math.floor(C.getContrast(mk(s.color), mk(p.color)) * 100) / 100, 21);
        const bad = !marked && ratio < 3;
        out.push(target("color-link", a, bad ? "fail" : "pass", bad ? "color-only" : "marked",
          bad ? { linkColor: s.color, textColor: p.color, ratio, suggested: { css: "text-decoration: underline" } } : {}, bad ? "color-only" : undefined));
      }
      return out;
    },

    zoom() {
      const el = document.querySelector("meta[name=viewport]");
      if (!el) return [];
      const v = Object.fromEntries((el.content || "").toLowerCase().split(/[,;]/).map((p) => p.split("=").map((x) => x.trim())));
      const bad = v["user-scalable"] === "no" || v["user-scalable"] === "0" || (v["maximum-scale"] && parseFloat(v["maximum-scale"]) < 2);
      const kept = (el.content || "").split(/\s*,\s*/).filter((p) => !/user-scalable|maximum-scale/i.test(p)).join(", ");
      return [target("zoom", el, bad ? "fail" : "pass", bad ? "blocked" : "allowed",
        { content: el.content, suggested: { html: `<meta name="viewport" content="${kept || "width=device-width, initial-scale=1"}">` } })];
    },

    "table-header"() {
      return all("table").filter((t) => seen(t) && !/^(presentation|none)$/.test(t.getAttribute("role") || "") && !t.querySelector("table")
        && t.rows.length >= 2 && Math.max(...[...t.rows].map((r) => r.cells.length)) >= 2)
        .map((t) => t.querySelector("th,[role=columnheader],[role=rowheader]")
          ? target("table-header", t, "pass", "has-headers")
          : target("table-header", t, "ask", "", { rows: [...t.rows].slice(0, 5).map((r) => [...r.cells].slice(0, 6).map((c) => cut(clean(c.innerText), 40))) }));
    },

    "focus-visible"() { return []; }, // 초점을 옮기며 화면을 찍어야 하므로 checks/focus.ts가 맡습니다.

    keyboard() {
      const out = [];
      for (const el of all("body *")) {
        if (/^(label|option|html|body|iframe|video|audio)$/.test(el.localName) || el.closest("svg") && el.localName !== "svg") continue;
        const heard = window.__clicks?.has(el) || el.hasAttribute("onclick");
        const cs = getComputedStyle(el);
        const pointer = cs.cursor === "pointer" && getComputedStyle(el.parentElement).cursor !== "pointer";
        if (!heard && !pointer) continue;
        if (!seen(el) || el.matches(FOCUSABLE) || el.closest("a[href],button,label,summary,[tabindex]:not([tabindex='-1'])")) continue;
        if (el.querySelector(FOCUSABLE) && !pointer) continue; // 이벤트 위임을 받는 껍데기
        if (el.querySelector("a[href],button,input,select,textarea")) continue;
        out.push(target("keyboard", el, "probe", "", { listens: !!heard, ...(asButton(el) ? { suggested: { html: asButton(el) } } : {}) }));
      }
      return out.slice(0, 12);
    },

    "page-title"() {
      const el = document.querySelector("head > title") || document.documentElement;
      const t = clean(document.title);
      const h1 = clean(document.querySelector("h1")?.innerText);
      return [t ? target("page-title", el, "ask", "", { title: t, h1, url: location.pathname })
        : target("page-title", el, "fail", "empty", { h1 })];
    },

    "link-purpose"() {
      const vague = /^(더보기|더 ?알아보기|자세히( ?보기)?|바로가기|보기|전체 ?보기|여기|클릭|링크|이동|상세( ?보기)?|more|read ?more|learn ?more|see ?more|view( ?all| ?more)?|details?|here|click ?here|go|link)$/i;
      const out = [];
      for (const a of all("a[href]")) {
        if (!seen(a) || !read(a)) continue;
        const n = name(a);
        if (!n) continue;
        if (!vague.test(n.replace(/[>›»→+.…]+$/u, "").trim())) { out.push(target("link-purpose", a, "pass", "specific")); continue; }
        const box = a.closest("p,li,td,th,dd,figcaption");
        const described = (a.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean).map((i) => clean(document.getElementById(i)?.textContent)).join(" ");
        const context = clean((box?.innerText || "").replace(a.innerText, "")) || null;
        out.push(target("link-purpose", a, "ask", "", { linkText: n, sameBlockText: context && cut(context, 300), describedBy: described || null }));
      }
      return out;
    },

    bypass() {
      const first = all("a[href^='#']").slice(0, 3).find((a) => { const id = decodeURIComponent(a.hash.slice(1)); return id && document.getElementById(id) && /본문|콘텐츠|컨텐츠|내용|건너|skip|main|content/i.test(name(a) || a.textContent); });
      const found = [first && "건너뛰기 링크", document.querySelector("main,[role=main]") && "본문 랜드마크", all("h1,h2,h3,[role=heading]").some(read) && "제목 요소"].filter(Boolean);
      return [target("bypass", document.body, found.length ? "pass" : "fail", found.length ? "available" : "none", { found })];
    },

    "label-in-name"() {
      const out = [];
      for (const el of all("button,a[href],[role=button],[role=link],[role=tab],[role=menuitem]")) {
        if (!(el.hasAttribute("aria-label") || el.hasAttribute("aria-labelledby")) || !seen(el)) continue;
        const text = visibleText(el);
        if (norm(text).length < 2) continue;
        const ok = norm(name(el)).includes(norm(text));
        out.push(target("label-in-name", el, ok ? "pass" : "fail", ok ? "included" : "mismatch", { visible: text, name: name(el), ...(ok ? {} : { suggested: { html: without(el, ["aria-label", "aria-labelledby"]) } }) }));
      }
      return out;
    },

    "target-size"() {
      const els = all(CONTROL).filter((el) => seen(el) && !el.closest("[aria-hidden=true]"));
      const boxes = els.map((el) => ({ el, r: el.getBoundingClientRect() }));
      const small = (b) => b.r.width < 24 || b.r.height < 24;
      const mid = (b) => [b.r.x + b.r.width / 2, b.r.y + b.r.height / 2];
      const out = [];
      for (const b of boxes) {
        if (!small(b)) { out.push(target("target-size", b.el, "pass", "large")); continue; }
        if (b.el.localName === "a" && getComputedStyle(b.el).display === "inline" && safe(() => D.isInTextBlock(b.el), false)) continue;
        if (b.el.matches("input[type=checkbox],input[type=radio]") && getComputedStyle(b.el).appearance !== "none") continue;
        const [x, y] = mid(b);
        const hit = boxes.find((o) => {
          if (o === b || o.el.contains(b.el) || b.el.contains(o.el)) return false;
          if (small(o)) { const [ox, oy] = mid(o); if (Math.hypot(x - ox, y - oy) < 24) return true; }
          const dx = Math.max(o.r.x - x, 0, x - o.r.right), dy = Math.max(o.r.y - y, 0, y - o.r.bottom);
          return Math.hypot(dx, dy) < 12;
        });
        if (hit) out.push(target("target-size", b.el, "fail", "small", { width: Math.round(b.r.width), height: Math.round(b.r.height), suggested: { css: "min-width: 24px; min-height: 24px" } }, `small|${b.el.localName}|${b.el.className}|${Math.round(b.r.width)}x${Math.round(b.r.height)}`));
        else out.push(target("target-size", b.el, "pass", "spaced"));
      }
      return out;
    },

    "page-lang"() {
      const el = document.documentElement;
      const lang = clean(el.getAttribute("lang"));
      const letters = (document.body.innerText.match(/\p{L}/gu) || []).slice(0, 5000);
      const hangul = letters.filter((c) => /[\uac00-\ud7a3]/.test(c)).length / (letters.length || 1);
      const want = hangul >= 0.5 ? "ko" : null;
      const facts = { lang: lang || null, hangulShare: Math.round(hangul * 100), ...(want ? { suggested: { html: `<html lang="${want}">` } } : {}) };
      const say = (o, r) => [target("page-lang", el, o, r, facts)];
      if (!lang) return say("fail", "missing");
      if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(lang)) return say("fail", "invalid");
      const isKo = /^ko\b/i.test(lang);
      if (letters.length >= 40 && ((want === "ko" && !isKo) || (hangul < 0.05 && isKo))) return say("fail", "mismatch");
      return say("pass", "matches");
    },

    "form-label"() {
      const out = [];
      for (const el of all("input,select,textarea")) {
        if (/^(hidden|submit|button|reset|image)$/.test(el.type) || !seen(el) || !read(el)) continue;
        const labels = [...(el.labels || [])].filter((l) => seen(l) && visibleText(l));
        const by = (el.getAttribute("aria-labelledby") || "").split(/\s+/).map((i) => document.getElementById(i)).filter((l) => l && seen(l));
        if (labels.length || by.length) { out.push(target("form-label", el, "pass", "labelled")); continue; }
        const n = name(el);
        if (!n) { out.push(target("form-label", el, "fail", "no-name", { needsImage: true })); continue; }
        const box = el.closest("form,fieldset,section,div");
        out.push(target("form-label", el, "ask", "", { placeholder: el.getAttribute("placeholder"), hiddenName: el.getAttribute("aria-label") || el.title || null,
          neighbours: [...(box?.querySelectorAll("button,label,legend,p,span,h2,h3") || [])].filter(seen).map((x) => cut(name(x) || visibleText(x), 60)).slice(0, 8), needsImage: true, around: true }));
      }
      return out;
    },

    "control-name"() {
      const out = [];
      for (const el of all("button,a[href],iframe,summary,[role=button],[role=link],[role=tab],[role=menuitem],[role=switch],[role=checkbox]")) {
        if (!seen(el) || !read(el)) continue;
        const n = name(el) || (el.localName === "iframe" ? clean(el.title) : "");
        out.push(target("control-name", el, n ? "pass" : "fail", n ? "named" : "empty", n ? {} : { needsImage: true, href: el.getAttribute("href") }));
      }
      return out;
    },
  };

  const without = (el, attrs) => { const c = el.cloneNode(true); attrs.forEach((a) => c.removeAttribute(a)); return c.outerHTML; };
  /** 글자만 담은 div와 span은 속성을 그대로 옮겨 button으로 바꿀 수 있습니다. */
  function asButton(el) {
    if (!/^(div|span|p|i|b|em|strong)$/.test(el.localName) || el.querySelector("div,p,ul,ol,table,h1,h2,h3")) return null;
    const b = document.createElement("button");
    b.type = "button";
    for (const a of el.attributes) if (!/^(role|onkey)/.test(a.name)) b.setAttribute(a.name, a.value);
    b.innerHTML = el.innerHTML;
    return b.outerHTML.length > 1500 ? null : b.outerHTML;
  }

  /** 배경은 두고 글자색의 밝기만 움직여 기준을 넘는 가장 가까운 색을 찾습니다. */
  function nearest(fg, bg, need) {
    const from = [fg.red, fg.green, fg.blue];
    const make = (v) => new C.Color(...v.map((x) => Math.round(x)), 1);
    let best = null;
    for (const end of [0, 255]) {
      for (let i = 1; i <= 100; i++) {
        const c = make(from.map((x) => x + ((end - x) * i) / 100));
        if (C.getContrast(bg, c) >= need + 0.05) { if (!best || i < best.i) best = { i, hex: c.toHexString() }; break; }
      }
    }
    return best ? best.hex : "#000000";
  }

  const state = () => {
    const parts = [location.href];
    for (const el of all("body *")) {
      if (/^(script|style)$/.test(el.localName)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (getComputedStyle(el).visibility === "hidden") continue;
      parts.push(el.localName + (el.children.length ? "" : clean(el.textContent)) + ["aria-expanded", "aria-selected", "aria-checked", "aria-pressed", "open", "data-state"].map((a) => el.getAttribute(a) ?? "").join());
    }
    return parts;
  };

  window.__a11y = {
    refresh, ref, name,
    collect(ids) { refresh(); return ids.flatMap((id) => safe(() => checks[id](), [])); },
    /** 요소 하나가 지금 통과하는지 같은 규칙으로 다시 봅니다. */
    recheck(id, r) {
      refresh();
      const list = checks[id]();
      return list.find((t) => t.ref === r) || null;
    },
    get: (r) => refs.get(r),
    byRef(r) { const el = refs.get(r); return el ? { ref: r, selector: selector(el), html: html(el), rect: rect(el), label: label(el) } : null; },
    bySelector(s) { const el = document.querySelector(s); return el ? ref(el) : null; },

    /** 고친 HTML과 CSS를 적용합니다. 되돌리는 함수는 undo에 남깁니다. */
    apply(r, fix) {
      const el = refs.get(r);
      if (!el || !el.isConnected) return { ok: false, why: "요소를 찾지 못했습니다" };
      const undo = [];
      let now = el;
      if (fix.html) {
        if (el === document.documentElement || el === document.body) {
          const doc = new DOMParser().parseFromString(fix.html, "text/html");
          const src = el === document.body ? doc.body : doc.documentElement;
          for (const a of src.attributes) { const old = el.getAttribute(a.name); undo.push(() => old === null ? el.removeAttribute(a.name) : el.setAttribute(a.name, old)); el.setAttribute(a.name, a.value); }
        } else {
          const tpl = document.createElement("template");
          tpl.innerHTML = fix.html.trim();
          const nodes = [...tpl.content.children];
          if (!nodes.length) return { ok: false, why: "HTML을 해석하지 못했습니다" };
          if (tpl.content.querySelector("script")) return { ok: false, why: "script는 적용하지 않습니다" };
          el.replaceWith(...nodes);
          undo.push(() => { nodes[0].replaceWith(el); nodes.slice(1).forEach((n) => n.remove()); });
          now = nodes.find((n) => n.localName === el.localName) || nodes.map((n) => n.querySelector(el.localName)).find(Boolean) || nodes[0];
        }
      }
      if (fix.css) { const old = now.getAttribute("style"); now.style.cssText += ";" + fix.css; undo.push(() => old === null ? now.removeAttribute("style") : now.setAttribute("style", old)); }
      if (fix.focusCss) {
        const st = document.createElement("style");
        st.textContent = `[data-fixed-focus]:focus, [data-fixed-focus]:focus-visible { ${fix.focusCss.split(";").filter((d) => d.trim()).map((d) => d.includes("!important") ? d : d + " !important").join(";")} }`;
        document.head.append(st); now.setAttribute("data-fixed-focus", "");
        undo.push(() => { st.remove(); now.removeAttribute("data-fixed-focus"); });
      }
      window.__undo = () => { undo.reverse().forEach((f) => safe(f)); window.__undo = null; };
      return { ok: true, ref: ref(now) };
    },

    state,
    /** 초점이 있는 요소와, 직전 상태에서 새로 나타난 요소를 알려 줍니다. */
    observe(before) {
      refresh();
      const now = state();
      const old = new Map();
      for (const p of before || []) old.set(p, (old.get(p) || 0) + 1);
      let added = 0;
      for (const p of now) { const n = old.get(p) || 0; if (n) old.set(p, n - 1); else added++; }
      const removed = [...old.values()].reduce((a, b) => a + b, 0);
      const a = document.activeElement;
      return { changed: added + removed > 0, added, removed, state: now,
        focus: a && a !== document.body ? { ref: ref(a), tag: a.localName, name: cut(name(a) || visibleText(a), 60), inside: !!window.__vis && !window.__vis.has(a) } : null };
    },
    visibleSet() { refresh(); window.__vis = new Set(all("body *").filter(seen)); },
    appeared() {
      const list = all("body *").filter((el) => seen(el) && !window.__vis?.has(el));
      const top = list.filter((el) => el.matches(FOCUSABLE) || window.__clicks?.has(el) || el.matches("[role=dialog],[role=listbox],[role=menu]"));
      return top.slice(0, 12).map((el) => ({ ref: ref(el), tag: el.localName, role: el.getAttribute("role"), name: cut(name(el) || visibleText(el), 50), focusable: el.matches(FOCUSABLE) && el.tabIndex >= 0 }));
    },
    widgets() {
      refresh();
      const pick = all("[aria-haspopup],[aria-expanded],[role=combobox],[role=tab][aria-selected=false]")
        .filter((el) => seen(el) && el.tabIndex >= 0 && el.matches(FOCUSABLE) && el.localName !== "select" && !el.disabled);
      return [...new Set(pick)].slice(0, 12).map((el) => target("keyboard", el, "widget", "", { haspopup: el.getAttribute("aria-haspopup"), expanded: el.getAttribute("aria-expanded"), role: el.getAttribute("role") }));
    },
    pageInfo() {
      return { title: document.title, h1: clean(document.querySelector("h1")?.innerText), width: document.documentElement.scrollWidth, height: Math.max(document.body.scrollHeight, document.documentElement.scrollHeight) };
    },
  };
})();
