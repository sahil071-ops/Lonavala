"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { AppGate } from "@/components/AppGate";
import { Nav } from "@/components/Nav";
import { OutboxBar } from "@/components/OutboxBar";
import { usePolling, useFreshOnOpen, type Snapshot } from "@/lib/client/store";
import { computeStandings } from "@/lib/standings";
import { formatPoints, round2 } from "@/lib/scoring";
import { checkinLine } from "@/lib/views";

const BAR = ["#14171a", "#4d565e", "#7d868e", "#aeb6bd", "#c9d0d6", "#d9dde0"];

export function BoardScreen() {
  useFreshOnOpen();
  usePolling(20_000);
  return <AppGate>{(snap) => <BoardView snap={snap} />}</AppGate>;
}

function BoardView({ snap }: { snap: Snapshot }) {
  const { state, viewer } = snap;
  const s = useMemo(() => computeStandings(state), [state]);
  const hasTeams = s.teams.length > 0;
  const [tab, setTab] = useState<"teams" | "climbers">(hasTeams ? "teams" : "climbers");
  const name = (id: string, n: string) => (id === viewer.id ? "You" : n);
  const teamName = new Map(state.teams.map((t) => [t.id, t.name]));
  const lastCheckin = (teamId: string) => state.checkins.find((k) => k.team_id === teamId);
  const canCheckIn = !!viewer.team_id || (viewer.role === "organiser" && hasTeams);

  const rows = tab === "teams" ? s.teams.map((t) => ({ id: t.id, name: t.name, points: t.points, rank: t.rank })) : s.climbers.map((c) => ({ id: c.id, name: name(c.id, c.name), points: c.points, rank: c.rank }));
  const [a, b] = rows;
  let headline = "Leaderboard";
  if (a && a.points > 0) {
    const you = a.name === "You";
    if (b && a.rank === b.rank) headline = `${a.name} and ${b.name} are level`;
    else if (b) headline = `${a.name} ${tab === "teams" || you ? "lead" : "leads"} by ${formatPoints(round2(a.points - b.points))}`;
    else headline = `${a.name} ${you ? "are" : "is"} in front`;
  }

  return (
    <main className="screen">
      <OutboxBar />
      <div style={{ flex: "none", background: "var(--ink)", color: "var(--white)", padding: "20px 16px 14px", display: "flex", flexDirection: "column", gap: 14 }}>
        <h1 className="cond" style={{ fontSize: 40, lineHeight: 0.95 }}>{headline}</h1>
        {hasTeams && (
          <div role="tablist" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, padding: 4, borderRadius: 12, background: "#353b41" }}>
            {(["teams", "climbers"] as const).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                style={{ height: 44, border: 0, borderRadius: 9, fontSize: 17, fontWeight: 700, background: tab === t ? "var(--white)" : "transparent", color: tab === t ? "var(--ink)" : "var(--white)" }}>
                {t === "teams" ? "Teams" : "Climbers"}
              </button>
            ))}
          </div>
        )}
      </div>
      <div style={{ flex: 1 }}>
        {tab === "teams" && s.teams.map((t) => {
          const members = t.climberIds.map((id) => s.climbers.find((c) => c.id === id)!).sort((x, y) => y.points - x.points);
          const k = lastCheckin(t.id);
          return (
            <section key={t.id} style={{ padding: 16, borderBottom: "1.5px solid var(--hairline)", background: t.rank === 1 && t.points > 0 ? "var(--yellow)" : "var(--white)" }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
                <span className="cond" style={{ width: 22, fontSize: 34, lineHeight: 1 }}>{t.rank}</span>
                <h2 className="cond" style={{ flex: 1, fontSize: 30, lineHeight: 1 }}>{t.name}</h2>
                <span className="cond" style={{ fontSize: 46, lineHeight: 0.9 }}>{formatPoints(t.points)}</span>
              </div>
              <div style={{ marginLeft: 34 }}>
                {t.points > 0 && (
                  <div aria-hidden="true" style={{ display: "flex", gap: 2, height: 14, margin: "12px 0 10px" }}>
                    {members.filter((m) => m.points > 0).map((m, i) => <span key={m.id} style={{ flex: m.points, background: BAR[i % BAR.length] }} />)}
                  </div>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", columnGap: 20, rowGap: 4, marginTop: t.points > 0 ? 0 : 10 }}>
                  {members.map((m) => (
                    <div key={m.id} style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name(m.id, m.name)}</span>
                      <b style={{ fontWeight: 700 }}>{formatPoints(m.points)}</b>
                    </div>
                  ))}
                </div>
                <div style={{ marginTop: 8, fontSize: 15, color: "#3f474e" }}>{k ? checkinLine(k) : "No check-in yet"}</div>
              </div>
            </section>
          );
        })}
        {tab === "climbers" && s.climbers.map((c) => (
          <div key={c.id} style={{ minHeight: 56, padding: "6px 16px", borderBottom: "1.5px solid var(--hairline)", display: "flex", alignItems: "center", gap: 12, background: c.id === viewer.id ? "#f7fcc6" : undefined }}>
            <span className="cond" style={{ width: 28, fontSize: 26 }}>{c.rank}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.15 }}>{name(c.id, c.name)}</div>
              <div style={{ fontSize: 14, color: "#3f474e" }}>{[c.team_id ? teamName.get(c.team_id) : "", `${c.routesDone} ${c.routesDone === 1 ? "route" : "routes"}`].filter(Boolean).join(", ")}</div>
            </div>
            <span className="cond" style={{ fontSize: 30 }}>{formatPoints(c.points)}</span>
          </div>
        ))}
        {canCheckIn && (
          <div style={{ padding: "12px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <span style={{ fontSize: 14, color: "var(--grey)" }}>Tell the others where your team is. It doesn&apos;t change the score.</span>
            <Link href="/checkin" className="btn btn-ink" style={{ flex: "none", height: 46, fontSize: 17, padding: "0 18px" }}>Check in</Link>
          </div>
        )}
      </div>
      <Nav current="board" />
    </main>
  );
}
