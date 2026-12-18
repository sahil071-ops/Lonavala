"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ListIcon, MountainIcon } from "@/components/Icons";
import type { Point } from "@/lib/standings";

export type WallRoute = {
  id: string;
  number: number;
  name: string;
  grade: string;
  points: string;
  meta: string;
  warning: string;
  isOpen: boolean;
  multi: boolean;
  line: Point[] | null;
  bolts: Point[];
  tag: Point | null;
  done: boolean;
};

export type WallCrag = { slug: string; name: string; photo: string | null; routes: WallRoute[] };

// The design draws the wall 540 units high; strokes are in those units.
const VH = 540;

function pathOf(line: Point[], vw: number) {
  return line.map(([x, y], i) => `${i ? "L" : "M"}${(x * vw).toFixed(1)} ${(y * VH).toFixed(1)}`).join(" ");
}

function firstPick(c: WallCrag | undefined): number | undefined {
  if (!c) return undefined;
  return (c.routes.find((r) => r.line && !r.done && r.isOpen) ?? c.routes.find((r) => r.line) ?? c.routes[0])?.number;
}

export function Wall({ crags, initialCrag, initialRoute, loggingOpen }: { crags: WallCrag[]; initialCrag?: string; initialRoute?: number; loggingOpen: boolean }) {
  const [slug, setSlug] = useState(() => (crags.some((c) => c.slug === initialCrag) ? initialCrag! : crags[0]?.slug));
  const crag = crags.find((c) => c.slug === slug) ?? crags[0];
  const [sel, setSel] = useState<number | undefined>(() => (initialRoute && crag?.routes.some((r) => r.number === initialRoute) ? initialRoute : firstPick(crag)));
  const [list, setList] = useState(false);
  const [aspect, setAspect] = useState<Record<string, number>>({});
  const box = useRef<HTMLDivElement>(null);

  const route = crag?.routes.find((r) => r.number === sel);
  const ratio = crag ? aspect[crag.slug] : undefined;
  const vw = ratio ? VH * ratio : 0;

  useEffect(() => {
    if (crag && sel !== undefined) window.history.replaceState(null, "", `/?crag=${crag.slug}&route=${sel}`);
  }, [crag, sel]);

  // Keep the selected route in view.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !route?.tag || !ratio) return;
    const x = route.tag[0] * el.scrollHeight * ratio;
    el.scrollLeft = Math.max(0, x - el.clientWidth / 2);
    // Only when the crag, route or photo size changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crag?.slug, sel, ratio]);

  const paths = useMemo(() => {
    if (!crag || !vw) return null;
    const drawn = crag.routes.filter((r) => r.line && r.line.length > 1);
    const join = (rs: WallRoute[]) => rs.map((r) => pathOf(r.line!, vw)).join(" ") || "M0 0";
    return {
      drawn,
      all: join(drawn),
      open: join(drawn.filter((r) => !r.done)),
      done: join(drawn.filter((r) => r.done)),
      dots: drawn.flatMap((r) => r.bolts).map(([x, y]) => `M${(x * vw).toFixed(1)} ${(y * VH).toFixed(1)}h0.01`).join(" ") || "M0 0",
    };
  }, [crag, vw]);

  if (!crag) return <p style={{ padding: 20 }}>No crags yet.</p>;

  const pickCrag = (c: WallCrag) => {
    setSlug(c.slug);
    setSel(firstPick(c));
  };
  const selPath = route?.line && vw ? pathOf(route.line, vw) : null;

  return (
    <>
      <div style={{ position: "sticky", top: 0, zIndex: 6, flex: "none", height: 60, padding: "0 10px", display: "flex", alignItems: "center", gap: 4, background: "var(--ink)", color: "var(--white)" }}>
        <div style={{ display: "flex", gap: 4, overflowX: "auto", scrollbarWidth: "none" }}>
          {crags.map((c) => (
            <button key={c.slug} onClick={() => pickCrag(c)} aria-pressed={c.slug === crag.slug}
              style={{ height: 44, padding: "0 10px", border: 0, borderRadius: 10, fontSize: 16, fontWeight: 700, whiteSpace: "nowrap", background: c.slug === crag.slug ? "var(--yellow)" : "transparent", color: c.slug === crag.slug ? "var(--ink)" : "var(--white)" }}>
              {c.name}
            </button>
          ))}
        </div>
        <button onClick={() => setList(!list)} aria-label={list ? "Show the wall" : "Show as a list"}
          style={{ marginLeft: "auto", flex: "none", width: 44, height: 44, border: 0, background: "transparent", color: "var(--white)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {list ? <MountainIcon /> : <ListIcon />}
        </button>
      </div>

      {!list && (
        <div ref={box} style={{ flex: "1 1 0", minHeight: 240, maxHeight: 720, overflowX: "auto", overflowY: "hidden", background: "#3a3632" }}>
          <div style={{ position: "relative", height: "100%", margin: "0 auto", aspectRatio: ratio ? String(ratio) : undefined, width: ratio ? undefined : "100%" }}>
            {crag.photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={crag.photo}
                src={crag.photo}
                alt={`${crag.name} with its route lines`}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (img.naturalHeight) setAspect((a) => ({ ...a, [crag.slug]: img.naturalWidth / img.naturalHeight }));
                }}
                ref={(img) => {
                  if (img?.complete && img.naturalHeight && !aspect[crag.slug]) setAspect((a) => ({ ...a, [crag.slug]: img.naturalWidth / img.naturalHeight }));
                }}
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }}
              />
            )}
            {paths && (
              <svg aria-hidden="true" viewBox={`0 0 ${vw} ${VH}`} preserveAspectRatio="none"
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", fill: "none", strokeLinecap: "round", strokeLinejoin: "round" }}>
                <path d={paths.all} stroke="#14171a" strokeWidth="7" />
                <path d={paths.open} stroke="#ffffff" strokeWidth="3.2" />
                <path d={paths.done} stroke="#14171a" strokeWidth="11" />
                <path d={paths.done} stroke="#e4ff3a" strokeWidth="7" />
                {selPath && <path d={selPath} stroke="#ffffff" strokeWidth="13" />}
                {selPath && <path d={selPath} stroke="#2349e0" strokeWidth="8" />}
                <path d={paths.dots} stroke="#14171a" strokeWidth="8" />
                <path d={paths.dots} stroke="#ffffff" strokeWidth="4" />
                {paths.drawn.map((r) => (
                  <path key={r.id} d={pathOf(r.line!, vw)} stroke="transparent" strokeWidth="26" pointerEvents="stroke" style={{ cursor: "pointer" }} onClick={() => setSel(r.number)} />
                ))}
              </svg>
            )}
            {vw > 0 && crag.routes.filter((r) => r.line && r.tag).map((r) => {
              const on = r.number === sel;
              return (
                <button key={r.id} onClick={() => setSel(r.number)} aria-label={`Route ${r.number}, ${r.name}`} aria-pressed={on}
                  style={{ position: "absolute", left: `${r.tag![0] * 100}%`, top: `${r.tag![1] * 100}%`, transform: "translate(-50%, -50%)", width: 32, height: 44, padding: 0, border: 0, background: "transparent", display: "flex", alignItems: "center", justifyContent: "center", zIndex: on ? 2 : 1 }}>
                  <span style={{ width: 30, height: 30, border: "2px solid var(--ink)", borderRadius: 8, fontSize: 17, fontWeight: 700, lineHeight: 1, display: "flex", alignItems: "center", justifyContent: "center", background: on ? "var(--blue)" : r.done ? "var(--yellow)" : "var(--white)", color: on ? "var(--white)" : "var(--ink)" }}>
                    {r.number}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {list && (
        <div style={{ flex: "1 1 0", minHeight: 0, overflowY: "auto", padding: "0 16px", maxWidth: 480, width: "100%", margin: "0 auto" }}>
          {crag.routes.map((r) => (
            <button key={r.id} onClick={() => { setSel(r.number); if (r.line) setList(false); }} aria-pressed={r.number === sel}
              style={{ width: "100%", minHeight: 62, padding: 0, border: 0, borderBottom: "1.5px solid var(--hairline)", background: r.number === sel ? "#f3f6ff" : "transparent", display: "flex", alignItems: "center", gap: 12, textAlign: "left" }}>
              <span className="cond" style={{ flex: "none", width: 52, fontSize: 24 }}>{r.grade}</span>
              <span style={{ flex: 1, minWidth: 0, fontSize: 17, fontWeight: 600 }}>{r.name}</span>
              <span className="cond" style={{ flex: "none", fontSize: 24 }}>{r.points}</span>
              <span style={{ flex: "none", width: 58, height: 28, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 700, background: !r.isOpen ? "var(--ink)" : r.done ? "var(--yellow)" : "var(--soft)", color: !r.isOpen ? "var(--white)" : "var(--ink)" }}>
                {!r.isOpen ? "Closed" : r.done ? "Done" : "To do"}
              </span>
            </button>
          ))}
        </div>
      )}

      {route && <RouteInfo route={route} loggingOpen={loggingOpen} />}
    </>
  );
}

function RouteInfo({ route, loggingOpen }: { route: WallRoute; loggingOpen: boolean }) {
  const line = route.warning || [route.meta, route.done ? "You have done this." : ""].filter(Boolean).join(". ");
  const canLog = route.isOpen && loggingOpen;
  return (
    <div style={{ flex: "none", padding: "12px 16px", display: "flex", flexDirection: "column", gap: 10, maxWidth: 480, width: "100%", margin: "0 auto" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div className="cond" style={{ flex: "none", minWidth: 52, height: 48, padding: "0 8px", border: "2px solid var(--ink)", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26 }}>{route.grade}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="cond" style={{ fontSize: 26, lineHeight: 1 }}>{route.name}</h1>
          <div title={line} style={{ fontSize: 15, lineHeight: 1.3, color: "var(--grey)", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{line}</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="cond" style={{ fontSize: 34, lineHeight: 0.9 }}>{route.points}</div>
          <div style={{ fontSize: 14, color: "var(--grey)" }}>{route.multi ? "all led" : "to lead"}</div>
        </div>
      </div>
      {canLog ? (
        <Link href={`/log/${route.id}`} className="btn btn-blue" style={{ height: 50, fontSize: 19 }}>
          {route.done ? "Log another lap" : "Log this climb"}
        </Link>
      ) : (
        <div className="btn" style={{ height: 50, fontSize: 17, background: "var(--soft)", color: "var(--grey)" }}>
          {!route.isOpen ? "Closed for now. You can read it but not log it." : "Logging has closed"}
        </div>
      )}
    </div>
  );
}
