"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatPoints } from "@/lib/scoring";

export type BoardData = {
  viewerId: string;
  teams: { id: string; name: string; rank: number; points: string; raw: number; members: { id: string; name: string; points: string; raw: number }[] }[];
  climbers: { id: string; name: string; team: string; rank: number; points: string; routes: number }[];
};

const BAR = ["#14171a", "#4d565e", "#7d868e", "#aeb6bd", "#c9d0d6", "#d9dde0"];

/** Refetch every 20 seconds while the page is visible, and when it comes back. */
function useLiveRefresh() {
  const router = useRouter();
  useEffect(() => {
    const tick = () => document.visibilityState === "visible" && router.refresh();
    const id = setInterval(tick, 20_000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [router]);
}

export function Board({ data }: { data: BoardData }) {
  useLiveRefresh();
  const hasTeams = data.teams.length > 0;
  const [tab, setTab] = useState<"teams" | "climbers">(hasTeams ? "teams" : "climbers");

  const [a, b] = tab === "teams" ? data.teams : data.climbers;
  let headline = "Leaderboard";
  if (a && Number(a.points) > 0) {
    const lead = b ? Math.round((Number(a.points) - Number(b.points)) * 100) / 100 : 0;
    const you = a.name === "You";
    headline = b && a.rank === b.rank ? `${a.name} and ${b.name} are level` : lead > 0 ? `${a.name} ${tab === "teams" || you ? "lead" : "leads"} by ${formatPoints(lead)}` : `${a.name} ${you ? "are" : "is"} in front`;
  }

  return (
    <>
      <div style={{ flex: "none", background: "var(--ink)", color: "var(--white)", padding: "18px 16px 16px", display: "flex", flexDirection: "column", gap: 12 }}>
        <h1 className="cond" style={{ fontSize: 40, lineHeight: 1 }}>{headline}</h1>
        {hasTeams && (
          <div role="tablist" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, padding: 4, borderRadius: 12, background: "#3a4046" }}>
            {(["teams", "climbers"] as const).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                style={{ height: 44, border: 0, borderRadius: 9, fontSize: 18, fontWeight: 700, background: tab === t ? "var(--white)" : "transparent", color: tab === t ? "var(--ink)" : "var(--white)" }}>
                {t === "teams" ? "Teams" : "Climbers"}
              </button>
            ))}
          </div>
        )}
      </div>
      <div style={{ flex: 1 }}>
        {tab === "teams" && data.teams.map((t) => {
          const mine = t.members.some((m) => m.id === data.viewerId);
          return (
            <section key={t.id} style={{ padding: "16px 16px 14px 20px", borderBottom: "1.5px solid var(--hairline)", background: t.rank === 1 && t.raw > 0 ? "var(--yellow)" : "var(--white)" }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
                <span className="cond" style={{ width: 22, fontSize: 34 }}>{t.rank}</span>
                <h2 className="cond" style={{ flex: 1, fontSize: 34, lineHeight: 1 }}>{t.name}{mine && <span className="sr-only"> (your team)</span>}</h2>
                <span className="cond" style={{ fontSize: 50, lineHeight: 0.9 }}>{t.points}</span>
              </div>
              <div style={{ marginLeft: 36 }}>
                {t.raw > 0 && (
                  <div aria-hidden="true" style={{ display: "flex", gap: 3, height: 14, margin: "10px 0 8px" }}>
                    {t.members.filter((m) => m.raw > 0).map((m, i) => <span key={m.id} style={{ flex: m.raw, background: BAR[i % BAR.length] }} />)}
                  </div>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 20, rowGap: 4, marginTop: t.raw > 0 ? 0 : 10, fontSize: 17 }}>
                  {t.members.map((m) => (
                    <div key={m.id} style={{ display: "flex", justifyContent: "space-between", fontWeight: m.id === data.viewerId ? 700 : 500 }}>
                      <span>{m.name}</span><span style={{ fontWeight: 700 }}>{m.points}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          );
        })}
        {tab === "climbers" && (
          <div style={{ padding: "4px 16px" }}>
            {data.climbers.map((c) => (
              <div key={c.id} className="row" style={{ minHeight: 56, fontWeight: c.id === data.viewerId ? 700 : 500, background: c.id === data.viewerId ? "#fafde0" : undefined }}>
                <span className="cond" style={{ width: 32, fontSize: 26 }}>{c.rank}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ fontSize: 18, fontWeight: 700 }}>{c.name}</span>
                  <span className="muted" style={{ display: "block", fontSize: 15 }}>{[c.team, `${c.routes} ${c.routes === 1 ? "route" : "routes"}`].filter(Boolean).join(", ")}</span>
                </span>
                <span className="cond" style={{ fontSize: 30 }}>{c.points}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
