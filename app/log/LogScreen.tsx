"use client";
import { useRef } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AppGate } from "@/components/AppGate";
import { enqueue, replacePending, useApp, type Snapshot } from "@/lib/client/store";
import { pendingClimb, pendingClimbs } from "@/lib/client/pending";
import { checkClimb, loggingClosedReason, type ResultInput } from "@/lib/rules";
import { hardestGrade, routeIndex } from "@/lib/standings";
import { newId } from "@/lib/ids";
import { LogForm } from "./LogForm";

export function LogScreen() {
  return <AppGate>{(snap) => <LogView snap={snap} />}</AppGate>;
}

function LogView({ snap }: { snap: Snapshot }) {
  const sp = useSearchParams();
  const router = useRouter();
  const { outbox } = useApp();
  const clientId = useRef(newId());
  const { state, viewer } = snap;

  const found = routeIndex(state).get(sp.get("route") ?? "");
  const editId = sp.get("edit");
  const pendingId = sp.get("pending");
  const pendingItem = pendingId ? outbox.find((i) => i.client_id === pendingId && i.kind === "log") : undefined;
  const serverEdit = editId ? state.climbs.find((c) => c.id === editId) : undefined;
  const editing = serverEdit ?? (pendingItem ? pendingClimb(state, pendingItem) : null);

  if (!found || (editId && !serverEdit) || (pendingId && !pendingItem)) {
    return (
      <main className="screen" style={{ padding: 20, gap: 12 }}>
        <h1 className="cond" style={{ fontSize: 40 }}>Not found</h1>
        <p style={{ margin: 0 }}>{pendingId ? "That climb has already been sent, or was discarded." : "That route or climb isn't here."}</p>
        <Link href={pendingId ? "/me" : "/"} className="btn btn-ink">{pendingId ? "My climbs" : "Back to the wall"}</Link>
      </main>
    );
  }
  const { route, crag } = found;

  // Where to go after saving: organisers fixing climbs go back to that list.
  const fromFix = sp.get("from") === "fix" && viewer.role === "organiser";
  // Organisers can log for any team. Everyone else logs for their own.
  const pickedTeam = viewer.role === "organiser" && !editing ? state.teams.find((t) => t.id === sp.get("team")) : undefined;

  // You, then your teammates. Editing keeps the climb's own team.
  const teamId = serverEdit ? serverEdit.team_id : pickedTeam ? pickedTeam.id : viewer.team_id;
  const team = state.climbers
    .filter((c) => (teamId ? c.team_id === teamId : c.id === viewer.id))
    .sort((a, b) => (a.id === viewer.id ? -1 : b.id === viewer.id ? 1 : a.name.localeCompare(b.name)));
  const ids = new Set(team.map((c) => c.id));

  // What these people already have on this route, sent or waiting, so the preview applies the cap and onsight rules.
  const climbs = [...state.climbs, ...pendingClimbs(state, outbox.filter((i) => i.owner === viewer.id))]
    .filter((c) => c.route_id === route.id && c.results.some((r) => ids.has(r.climber_id)));

  const now = new Date();
  const closed = loggingClosedReason(state.event, now, editing ? new Date(editing.climbed_at) : now, viewer)
    ?? (!editing && !route.is_open ? "This route is closed. You can read it but not log it." : null);

  async function onSubmit(inputs: ResultInput[]): Promise<string | null> {
    if (pendingItem) {
      if (pendingItem.status === "sending") return "It's sending right now. Try again in a moment.";
      const check = checkClimb(state, viewer, { ...pendingItem.body, results: inputs }, new Date());
      if (!check.ok) return check.error;
      await replacePending(pendingItem.client_id, { results: inputs });
      router.push("/me");
      return null;
    }
    if (serverEdit) {
      const check = checkClimb(state, viewer, { results: inputs }, new Date(), serverEdit);
      if (!check.ok) return check.error;
      await enqueue({ client_id: newId(), kind: "edit", url: `/api/climbs/${serverEdit.id}`, method: "PUT", body: { results: inputs }, climb_id: serverEdit.id, label: `Change to ${route.name}` });
      router.push(fromFix ? "/organise/climbs" : "/me");
      return null;
    }
    const body = { client_id: clientId.current, route_id: route.id, climbed_at: new Date().toISOString(), results: inputs };
    const check = checkClimb(state, viewer, body, new Date());
    if (!check.ok) return check.error;
    await enqueue({ client_id: body.client_id, kind: "log", url: "/api/climbs", method: "POST", body, label: route.name });
    router.push(teamId === viewer.team_id ? `/logged?c=${body.client_id}` : "/organise/climbs");
    return null;
  }

  return (
    <LogForm
      key={`${route.id}:${editId ?? pendingId ?? "new"}:${teamId ?? ""}`}
      viewerId={viewer.id}
      scoring={state.event.scoring}
      crag={{ ...crag, routes: [route] }}
      team={team}
      climbs={climbs}
      editing={editing}
      grade={hardestGrade(state.event.scoring, route)}
      closed={closed}
      onSubmit={onSubmit}
      backHref={fromFix ? "/organise/climbs" : editing ? "/me" : `/?crag=${crag.slug}&route=${route.number}`}
      backLabel={fromFix ? "Back to climbs" : editing ? "Back to my climbs" : "Back to the wall"}
      above={viewer.role === "organiser" && !editing && state.teams.length > 0 ? (
        <label className="field-label" style={{ fontSize: 16 }}>
          Logging for
          <select
            className="field"
            value={teamId ?? ""}
            onChange={(e) => {
              const q = new URLSearchParams(sp.toString());
              if (e.target.value && e.target.value !== viewer.team_id) q.set("team", e.target.value);
              else q.delete("team");
              router.replace(`/log?${q.toString()}`);
            }}
          >
            {!viewer.team_id && <option value="">Just you</option>}
            {state.teams.map((t) => <option key={t.id} value={t.id}>{t.id === viewer.team_id ? `${t.name} (your team)` : t.name}</option>)}
          </select>
        </label>
      ) : null}
      saveLabel={editing ? "Save changes" : "Log climb"}
    />
  );
}
