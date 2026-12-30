"use client";

import { useEffect, useRef } from "react";
import type { Finding, Rect } from "@/lib/types";
import type { Shot } from "./demo";

const pct = (n: number, of: number) => `${(n / of) * 100}%`;
export const boxStyle = (r: Rect, s: Shot) => ({ left: pct(r.x, s.width), top: pct(r.y, s.height), width: pct(r.w, s.width), height: pct(r.h, s.height) });
const inside = (r: Rect, s: Shot) => r.w > 0 && r.h > 0 && r.y < s.height && r.x < s.width && r.x + r.w > 0 && !(r.w >= s.width && r.h >= s.height * 0.9);

/** 진단한 화면. 진단 중에는 지금 보는 요소를, 끝난 뒤에는 문제의 위치를 겹쳐 보여 줍니다. */
export function Screen({ shot, scan, waiting, address, findings, current, onPick }: { shot: Shot | null; scan?: { check: string; rects: Rect[] } | null; waiting?: boolean; address: string; findings?: Finding[]; current?: string | null; onPick?: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const picked = findings?.find((f) => f.id === current);
  useEffect(() => {
    const el = box.current;
    const r = picked?.places[0].rect;
    if (!el || !r || !shot) return;
    const k = el.clientWidth / shot.width;
    el.scrollTo({ top: Math.max(0, r.y * k - el.clientHeight / 2 + Math.min(r.h * k, el.clientHeight) / 2), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [picked, shot]);

  return (
    <div className="screen">
      <p className="screen-top">{address.replace(/^https?:\/\//, "")}</p>
      <div className="screen-body" ref={box} tabIndex={0} role="group" aria-label="진단한 화면">
        {shot ? (
          <div className="screen-in">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={shot.src} width={shot.width} height={shot.height} alt="진단한 페이지의 화면" />
            {scan?.rects.filter((r) => inside(r, shot)).map((r, i) => <span key={`${scan.check}${i}`} className="scan" style={boxStyle(r, shot)} />)}
            {picked?.places.filter((p) => inside(p.rect, shot)).map((p) => <span key={p.ref} className="mark" style={boxStyle(p.rect, shot)} />)}
            {findings?.filter((f) => inside(f.places[0].rect, shot)).map((f) => (
              <button key={f.id} type="button" className={`pin ${f.id === current ? "on" : ""}`} style={{ left: `clamp(16px, ${pct(f.places[0].rect.x, shot.width)}, calc(100% - 16px))`, top: `max(16px, ${pct(f.places[0].rect.y, shot.height)})` }} aria-label={`${f.id}번 문제: ${f.title}`} onClick={() => onPick?.(f.id)}>{f.id}</button>
            ))}
          </div>
        ) : <p className="screen-wait">{waiting ? "페이지를 여는 중입니다" : "화면을 가져오지 못했습니다"}</p>}
      </div>
    </div>
  );
}
