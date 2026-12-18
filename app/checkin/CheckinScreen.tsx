"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AppGate } from "@/components/AppGate";
import { BackIcon } from "@/components/Icons";
import { enqueue, type Snapshot } from "@/lib/client/store";
import { checkCheckin, checkinPlaces } from "@/lib/rules";
import { checkinLine } from "@/lib/views";
import { newId } from "@/lib/ids";

export function CheckinScreen() {
  return <AppGate>{(snap) => <CheckinView snap={snap} />}</AppGate>;
}

// No GPS: the team says where it is. Never affects the score.
function CheckinView({ snap }: { snap: Snapshot }) {
  const { state, viewer } = snap;
  const sp = useSearchParams();
  const router = useRouter();
  const clientId = useRef(newId());
  const organiser = viewer.role === "organiser";
  const [teamId, setTeamId] = useState(() => sp.get("team") ?? viewer.team_id ?? (organiser ? state.teams[0]?.id ?? "" : ""));
  const team = state.teams.find((t) => t.id === teamId);
  const last = state.checkins.find((k) => k.team_id === teamId);
  const places = checkinPlaces(state);
  const [place, setPlace] = useState(() => (last?.direction === "arrived" ? last.place : "") || places[0]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  // Who's at each place now: teams whose latest check-in says they arrived there.
  const here = new Map<string, string[]>();
  for (const t of state.teams) {
    if (t.id === teamId) continue;
    const k = state.checkins.find((x) => x.team_id === t.id);
    if (k?.direction === "arrived") here.set(k.place, [...(here.get(k.place) ?? []), t.name]);
  }

  async function send(direction: "arrived" | "left") {
    const body = { client_id: clientId.current, team_id: teamId, place, direction, note, at: new Date().toISOString() };
    const check = checkCheckin(state, viewer, body, new Date());
    if (!check.ok) return setError(check.error);
    await enqueue({ client_id: body.client_id, kind: "checkin", url: "/api/checkins", method: "POST", body, label: `Check-in at ${place}` });
    router.push("/board");
  }

  if (!team) {
    return (
      <main className="screen" style={{ padding: 20, gap: 12 }}>
        <h1 className="cond" style={{ fontSize: 40 }}>No team</h1>
        <p style={{ margin: 0 }}>You&apos;re not on a team yet, so there&apos;s nothing to check in. Ask the organiser to add you to one.</p>
        <Link href="/board" className="btn btn-ink">Back to the leaderboard</Link>
      </main>
    );
  }

  return (
    <main className="screen">
      <div className="top" style={{ paddingTop: 8, gap: 6 }}>
        <Link href="/board" className="back"><BackIcon />Leaderboard</Link>
        <h1 className="cond" style={{ fontSize: 40, lineHeight: 0.95 }}>Where is {team.name}?</h1>
        <div style={{ color: "var(--on-dark-soft)" }}>{last ? `Last seen: ${checkinLine(last)}` : "No check-in yet"}</div>
      </div>
      <div style={{ flex: 1, padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
        {organiser && state.teams.length > 1 && (
          <label style={{ display: "flex", flexDirection: "column", gap: 6, fontWeight: 700 }}>
            Team
            <select value={teamId} onChange={(e) => setTeamId(e.target.value)} style={{ height: 48, borderRadius: 10, border: "2px solid var(--ink)", padding: "0 10px", fontSize: 18, background: "var(--white)" }}>
              {state.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
        )}
        <div role="group" aria-label="Place" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {places.map((p) => (
            <button key={p} onClick={() => setPlace(p)} aria-pressed={p === place}
              style={{ minHeight: 84, padding: "0 18px", border: "2px solid var(--ink)", borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, textAlign: "left", background: p === place ? "var(--yellow)" : "var(--white)" }}>
              <span className="cond" style={{ fontSize: 30 }}>{p}</span>
              <span style={{ fontSize: 15, fontWeight: 600, textAlign: "right" }}>{here.get(p)?.length ? `${here.get(p)!.join(", ")} here` : ""}</span>
            </button>
          ))}
        </div>
        <label htmlFor="note" style={{ marginTop: 8, fontSize: 18, fontWeight: 700 }}>Note <span style={{ fontWeight: 500, color: "var(--grey)" }}>(optional)</span></label>
        <input id="note" type="text" value={note} maxLength={140} onChange={(e) => setNote(e.target.value)} placeholder="Back by 5"
          style={{ height: 54, border: "2px solid var(--ink)", borderRadius: 10, padding: "0 14px", fontSize: 18, background: "var(--white)" }} />
        {error && <p role="alert" className="error" style={{ margin: 0 }}>{error}</p>}
      </div>
      <div style={{ position: "sticky", bottom: 0, background: "var(--white)", flex: "none", padding: "8px 16px calc(22px + env(safe-area-inset-bottom))", display: "grid", gridTemplateColumns: "2fr 1fr", gap: 10 }}>
        <button className="btn btn-blue" style={{ height: 58 }} onClick={() => send("arrived")}>We&apos;re here</button>
        <button className="btn btn-outline" style={{ height: 58, fontSize: 18 }} onClick={() => send("left")}>We&apos;ve left</button>
      </div>
    </main>
  );
}
