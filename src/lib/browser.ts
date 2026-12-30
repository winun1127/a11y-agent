import { existsSync, mkdirSync, copyFileSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium, type Browser, type Page } from "playwright-core";
import { startGuardProxy } from "./guard";
import type { SampleId } from "./types";

const root = /*turbopackIgnore: true*/ process.cwd();
const VIEW = { width: 1280, height: 800 };
export const SAMPLE_ORIGIN = "https://acme.example";
const MIME: Record<string, string> = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml" };

const inpage = (f: string) => readFileSync(path.join(root, "src/inpage", f), "utf8");
let scripts: { before: string; engine: string } | null = null;
const load = () => (scripts ??= { before: inpage("before-load.js"), engine: readFileSync(path.join(root, "node_modules/axe-core/axe.min.js"), "utf8") + "\n;" + inpage("engine.js") });

// 요청 둘이 함께 와도 브라우저는 한 번만 풉니다. 덜 풀린 파일을 실행하지 않게 합니다.
let unpacked: Promise<string> | null = null;

async function launch(proxy: string | undefined): Promise<Browser> {
  const options = { headless: true, proxy: proxy ? { server: proxy, bypass: "<-loopback>" } : undefined };
  if (process.env.VERCEL) {
    const { default: pack } = await import("@sparticuz/chromium");
    pack.setGraphicsMode = false;
    // 글꼴 폴더가 먼저 있으면 꾸러미가 글꼴 설정을 풀지 않아 브라우저가 죽습니다. 반드시 이 순서여야 합니다.
    const executablePath = await (unpacked ??= pack.executablePath().catch((e) => { unpacked = null; throw e; }));
    // 서버리스 환경에는 한글 글꼴이 없어 글자가 네모로 찍힙니다.
    mkdirSync("/tmp/fonts", { recursive: true });
    for (const f of ["Pretendard-Regular.otf", "Pretendard-Bold.otf"])
      if (!existsSync(`/tmp/fonts/${f}`)) copyFileSync(path.join(root, "node_modules/pretendard/dist/public/static", f), `/tmp/fonts/${f}`);
    return chromium.launch({ ...options, executablePath, args: pack.args.filter((a) => !/disable-web-security|allow-running-insecure/.test(a)) });
  }
  const local = process.env.CHROMIUM_PATH ?? "/opt/pw-browsers/chromium";
  return chromium.launch({ ...options, ...(existsSync(/*turbopackIgnore: true*/ local) ? { executablePath: local } : {}) });
}

export type Opened = { page: Page; close: () => Promise<void>; reopen: () => Promise<void> };

/** 주소나 샘플을 엽니다. GET이 아닌 요청과 페이지 이동은 막아, 진단이 사이트에 흔적을 남기지 않게 합니다. */
export async function openPage(target: { sample: SampleId } | { url: URL }): Promise<Opened> {
  // 회사 프록시 뒤에서 개발할 때는 그 프록시를 그대로 씁니다.
  const devProxy = !process.env.VERCEL && process.env.NODE_ENV !== "production" ? process.env.HTTPS_PROXY : undefined;
  const guard = "url" in target && !devProxy ? await startGuardProxy() : null;
  const browser = await launch("url" in target ? (guard?.url ?? devProxy) : undefined).catch((e) => { guard?.close(); throw e; });
  const close = async () => { await browser.close().catch(() => {}); guard?.close(); };
  try {
    const context = await browser.newContext({ viewport: VIEW, locale: "ko-KR", serviceWorkers: "block", acceptDownloads: false, reducedMotion: "reduce", bypassCSP: true });
    const page = await context.newPage();
    page.setDefaultTimeout(8_000);
    context.on("page", (p) => { if (p !== page) p.close().catch(() => {}); });
    page.on("dialog", (d) => d.dismiss().catch(() => {}));
    await page.addInitScript(load().before);

    let ready = false;
    await context.route("**/*", async (route) => {
      const req = route.request();
      if (ready && ((req.isNavigationRequest() && req.frame() === page.mainFrame()) || req.method() !== "GET")) return route.abort();
      if ("sample" in target) {
        const u = new URL(req.url());
        const file = path.normalize(path.join(/*turbopackIgnore: true*/ root, "public/samples", u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
        if (u.origin !== SAMPLE_ORIGIN || !file.startsWith(path.join(root, "public/samples") + path.sep) || !existsSync(/*turbopackIgnore: true*/ file)) return route.fulfill({ status: 404, body: "" });
        return route.fulfill({ body: await readFile(/*turbopackIgnore: true*/ file), contentType: MIME[path.extname(file)] ?? "application/octet-stream" });
      }
      return route.continue();
    });

    const address = "sample" in target ? `${SAMPLE_ORIGIN}/${target.sample}/` : target.url.href;
    const go = async () => {
      ready = false;
      const res = await page.goto(address, { waitUntil: "domcontentloaded", timeout: 25_000 }).catch(async (e: Error) => {
        // 느린 스크립트 하나 때문에 끝나지 않을 뿐 내용은 보이는 페이지가 많습니다.
        if (/Timeout/i.test(e.message) && (await page.evaluate("document.body?.innerText.trim().length ?? 0").catch(() => 0)) as number > 50) return null;
        console.error("goto", e.message.split("\n")[0]);
        throw new Error(/ERR_TUNNEL|ERR_PROXY|403/.test(e.message) ? "공개된 주소가 아니거나 연결할 수 없는 사이트입니다" : /Timeout/i.test(e.message) ? "25초 안에 페이지가 열리지 않았습니다" : "페이지를 열지 못했습니다. 주소를 확인해 주세요");
      });
      if (res && res.status() >= 400) throw new Error(`사이트가 접속을 거절했습니다 (HTTP ${res.status()}). 자동화된 브라우저를 막는 사이트일 수 있습니다`);
      if (res && !/html/i.test(res.headers()["content-type"] ?? "html")) throw new Error("웹 페이지가 아닙니다");
      await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
      ready = true;
      await page.evaluate(load().engine);
    };
    await go();
    return { page, close, reopen: go };
  } catch (e) {
    await close();
    throw e;
  }
}
