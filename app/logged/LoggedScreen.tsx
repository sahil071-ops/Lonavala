"use client";
import { useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AppGate } from "@/components/AppGate";
import { refresh, useApp, type Snapshot } from "@/lib/client/store";
import { pendingClimb, pendingClimbs } from "@/lib/client/pending";
import { computeStandings, hardestGrade, openRouteCount, routeIndex, type Climb } from "@/lib/standings";
import { formatPoints, round2 } from "@/lib/scoring";
import { rankMessage } from "@/lib/messages";
import { describeClimb } from "@/lib/views";
import { fitLine, toPath } from "@/lib/line";
import { LoggedActions } from "./LoggedActions";

export function LoggedScreen() {
  return <AppGate>{(snap) => <LoggedView snap={snap} />}</AppGate>;
}

const sentence = (s?: string) => (s ? (/[.!?]$/.test(s) ? s : s + ".") : "");

function gainOf(snap: Snapshot, climb: Climb, others: Climb[], isPending: boolean) {
  const base = { ...snap.state, climbs: [...snap.state.climbs, ...others] };
  const before = computeStandings(base, { exclude: climb.id });
  const after = isPending ? computeStandings(base, { exclude: climb.id, extra: [climb] }) : computeStandings(base);
  const pts = (s: typeof after, id: string) => s.climbers.find((c) => c.id === id)?.points ?? 0;
  const gained = round2(climb.results.reduce((a, r) => a + pts(after, r.climber_id) - pts(before, r.climber_id), 0));
  return { before, after, gained };
}

function LoggedView({ snap }: { snap: Snapshot }) {
  const sp = useSearchParams();
  const app = useApp();
  const cid = sp.get("c") ?? "";
  const { state, viewer } = snap;

  const server = state.climbs.find((c) => c.client_id === cid);
  const item = app.outbox.find((i) => i.client_id === cid && i.kind === "log");
  const sentButNotLoaded = !server && !item && cid in app.sent;

  useEffect(() => {
    if (sentButNotLoaded) void refresh();
  }, [sentButNotLoaded]);

  const climb = server ?? (item ? pendingClimb(state, item) : null);
  const found = climb ? routeIndex(state).get(climb.route_id) : undefined;
  if (!climb || !found) {
    return (
      <main className="screen yellow" style={{ padding: 20, gap: 12, justifyContent: "center" }}>
        <h1 className="cond" style={{ fontSize: 44, lineHeight: 1 }}>{sentButNotLoaded ? "Saved" : "Nothing here"}</h1>
        <p style={{ margin: 0 }}>{sentButNotLoaded ? "Updating the scores…" : "That climb was discarded, or isn't on this phone."}</p>
        <Link href="/" className="btn btn-ink">Back to the wall</Link>
      </main>
    );
  }
  const { route, crag } = found;
  const multi = route.pitches.length > 1;
  const pending = !server;
  // Other climbs still waiting, so a preview counts them too.
  const others = pending ? pendingClimbs(state, app.outbox.filter((i) => i.owner === viewer.id && i.client_id !== cid)) : [];
  const { before, after, gained } = gainOf(snap, climb, others, pending);

  const focusId = climb.results.some((r) => r.climber_id === viewer.id) ? viewer.id : climb.results[0]?.climber_id;
  const msg = rankMessage({
    before, after, focusId, you: focusId === viewer.id, viewerId: viewer.id, teamId: climb.team_id,
    focusName: state.climbers.find((c) => c.id === focusId)?.name ?? "",
  });

  const removed = !!server?.removed_at;
  const doneCount = (pending ? before : after).climbers.find((c) => c.id === viewer.id)?.routesDone ?? 0;
  const total = openRouteCount(state);
  const art = toPath(fitLine(route.line, { x: 250, y: 30, w: 120, h: 450 }));
  const desc = `${multi ? hardestGrade(state.event.scoring, route) : route.pitches[0]?.grade}, ${describeClimb(climb, state.climbers, viewer.id, multi)}`;

  let title = "Climb logged";
  if (removed) title = "Climb removed";
  else if (item?.status === "refused") title = "Not saved";
  else if (pending) title = "Saved on this phone";

  return (
    <main className="screen yellow">
      <div style={{ position: "relative", flex: "none", height: "min(520px, 58dvh)", overflow: "hidden" }}>
        <svg aria-hidden="true" viewBox="0 0 390 520" preserveAspectRatio="xMaxYMid meet" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", fill: "none", strokeLinecap: "round", strokeLinejoin: "round" }}>
          <path d={art} stroke="#14171a" strokeWidth="16" />
        </svg>
        <div style={{ position: "absolute", left: 20, top: 28, right: 20 }}>
          <div style={{ fontSize: 19, fontWeight: 700 }}>{title}</div>
          <div className="cond" style={{ marginLeft: -6, fontSize: "min(200px, 24dvh)", lineHeight: 0.86, letterSpacing: -4, textDecoration: removed || item?.status === "refused" ? "line-through" : undefined }}>
            +{formatPoints(removed ? 0 : gained)}
          </div>
          <h1 className="cond" style={{ margin: "14px 0 0", fontSize: 44, lineHeight: 0.95, maxWidth: 260 }}>{route.name}</h1>
          <div style={{ marginTop: 6, fontSize: 18, fontWeight: 600, maxWidth: 250 }}>{desc}</div>
        </div>
        <div style={{ position: "absolute", left: 20, bottom: 16, fontSize: 16, fontWeight: 600 }}>{doneCount} of {total} routes done</div>
      </div>
      <div style={{ flex: 1, background: "var(--ink)", color: "var(--white)", padding: "22px 20px calc(20px + env(safe-area-inset-bottom))", display: "flex", flexDirection: "column", gap: 14 }}>
        {removed ? (
          <div className="cond" style={{ fontSize: 34, lineHeight: 1 }}>Undone. It no longer counts.</div>
        ) : item?.status === "refused" ? (
          <div>
            <div className="cond" style={{ fontSize: 34, lineHeight: 1 }}>The server didn&apos;t take it</div>
            <div style={{ marginTop: 6, fontSize: 17, lineHeight: 1.4 }}>{sentence(item.error)} It stays on this phone until you discard it.</div>
          </div>
        ) : pending ? (
          <div aria-live="polite">
            <div className="cond" style={{ fontSize: 34, lineHeight: 1 }}>{item?.status === "sending" ? "Sending…" : "Waiting to send"}</div>
            <div style={{ marginTop: 6, fontSize: 17, lineHeight: 1.4 }}>
              {item?.status === "sending" ? "Hang on a second." : "No signal. It'll send by itself when there is some, so keep the app open or come back to it."} The points above are a preview until it&apos;s sent.
            </div>
          </div>
        ) : (
          <div aria-live="polite">
            <div className="cond" style={{ fontSize: 34, lineHeight: 1 }}>{msg.headline}</div>
            <div style={{ marginTop: 6, fontSize: 17, lineHeight: 1.4 }}>{msg.body}</div>
          </div>
        )}
        <LoggedActions
          clientId={cid}
          climbId={server?.id ?? null}
          pending={pending}
          refused={item?.status === "refused"}
          removed={removed}
          routeName={route.name}
          logHref={`/log?route=${route.id}`}
          share={{ points: formatPoints(gained), route: route.name, desc, done: `${doneCount} of ${total} routes done`, line: route.line }}
        />
      </div>
    </main>
  );
}
