"use client";

import { useEffect, useRef } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import type { Run, Shot } from "@/lib/conversation";
import type { Finding, Rect } from "@/lib/types";
import { cn } from "@/lib/utils";

const pct = (n: number, of: number) => `${(n / of) * 100}%`;
const boxStyle = (r: Rect, s: Shot) => ({ left: pct(r.x, s.width), top: pct(r.y, s.height), width: pct(r.w, s.width), height: pct(r.h, s.height) });
const inside = (r: Rect, s: Shot) => r.w > 0 && r.h > 0 && r.y < s.height && r.x < s.width && r.x + r.w > 0 && !(r.w >= s.width && r.h >= s.height * 0.9);

/** 진단한 화면. 진단 중에는 지금 보는 요소를, 끝난 뒤에는 문제의 위치를 겹쳐 보여 줍니다. */
export function Screen({ shot, scan, findings, current, onPick, className }: { shot: Shot | null; scan?: Run["scan"]; findings?: Finding[]; current?: Finding; onPick?: (id: string) => void; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    const r = current?.places[0].rect;
    if (!el || !r || !shot) return;
    const k = el.clientWidth / shot.width;
    el.scrollTo({ top: Math.max(0, r.y * k - el.clientHeight / 2 + Math.min(r.h * k, el.clientHeight) / 2), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [current, shot]);

  if (!shot) return <div className={cn("space-y-3 p-4", className)}><Skeleton className="h-8 w-full" /><Skeleton className="h-48 w-full" /><div className="grid grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}</div></div>;
  return (
    <div ref={box} tabIndex={0} role="group" aria-label="진단한 화면" className={cn("overflow-auto bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset", className)}>
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={shot.src} width={shot.width} height={shot.height} alt="진단한 페이지의 화면" className="block h-auto w-full" />
        {scan?.rects.filter((r) => inside(r, shot)).map((r, i) => <span key={`${scan.check}${i}`} className="pointer-events-none absolute rounded-xs bg-blue-600/15 outline-2 outline-blue-600" style={boxStyle(r, shot)} />)}
        {current?.places.filter((p) => inside(p.rect, shot)).map((p) => <span key={p.ref} className="pointer-events-none absolute rounded-xs outline-3 outline-offset-2 outline-red-600 ring-7 ring-white" style={boxStyle(p.rect, shot)} />)}
        {findings?.filter((f) => inside(f.places[0].rect, shot)).map((f) => (
          <button key={f.id} type="button" aria-label={`${f.id}. ${f.title}`} aria-pressed={f === current} onClick={() => onPick?.(f.id)}
            className={cn("absolute grid size-6 -translate-1/2 place-items-center rounded-full border-2 border-white bg-foreground text-xs font-semibold text-white tabular-nums hover:z-10 focus-visible:z-10 focus-visible:ring-3 focus-visible:ring-blue-600 focus-visible:outline-none", f === current && "z-10 size-7 bg-red-700")}
            style={{ left: `clamp(14px, ${pct(f.places[0].rect.x, shot.width)}, calc(100% - 14px))`, top: `max(14px, ${pct(f.places[0].rect.y, shot.height)})` }}>{f.id}</button>
        ))}
      </div>
    </div>
  );
}
