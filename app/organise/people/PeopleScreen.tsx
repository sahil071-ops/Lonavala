"use client";
import { useCallback, useEffect, useState } from "react";
import { OrganiserGate } from "@/components/OrganiserGate";
import { Top } from "@/components/Top";
import { Sheet } from "@/components/Sheet";
import type { Snapshot } from "@/lib/client/store";
import { admin } from "@/lib/client/admin";
import type { PersonStatus } from "@/app/api/admin/people/route";

export function PeopleScreen() {
  return <OrganiserGate>{(snap) => <PeopleView snap={snap} />}</OrganiserGate>;
}

type Issued = { name: string; code: string; link: string; whatsapp: string; self: boolean };
type Open =
  | { kind: "code"; issued: Issued }
  | { kind: "person"; id: string }
  | { kind: "team"; id: string }
  | { kind: "add-climbers"; team: string }
  | { kind: "add-team" }
  | null;

function statusLine(p: PersonStatus, isMe: boolean): string {
  if (p.code_used_at) return p.role === "organiser" ? "Organiser, signed in" : "Signed in";
  if (p.has_code) return "Code sent, not signed in";
  if (p.role === "organiser" && isMe) return "Organiser";
  return "No code sent yet";
}

function PeopleView({ snap }: { snap: Snapshot }) {
  const { state, viewer } = snap;
  const [people, setPeople] = useState<PersonStatus[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [open, setOpen] = useState<Open>(null);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/people", { cache: "no-store" });
      if (!res.ok) throw new Error();
      setPeople((await res.json()).people);
      setLoadError("");
    } catch {
      setLoadError("Couldn't load people. This screen needs signal.");
    }
  }, []);
  useEffect(() => { load(); }, [load, state]);

  const close = useCallback(() => setOpen(null), []);

  async function issue(p: PersonStatus) {
    const isMe = p.id === viewer.id;
    if (isMe && !window.confirm("Make a new code for yourself? This phone and any other will be signed out, and you'll need the new code to get back in.")) return;
    if (!isMe && p.code_used_at && !window.confirm(`${p.name} is signed in. A new code signs them out on every phone until they use it. Go ahead?`)) return;
    setBusyId(p.id);
    setError("");
    const r = await admin<Issued>(`/api/admin/climbers/${p.id}/code`, "POST");
    setBusyId("");
    if (!r.ok) return setError(r.error);
    setOpen({ kind: "code", issued: r.data });
    load();
  }

  const groups = [
    ...state.teams.map((t) => ({ id: t.id, name: t.name, people: (people ?? []).filter((p) => p.team_id === t.id) })),
    { id: "", name: "No team", people: (people ?? []).filter((p) => !p.team_id) },
  ].filter((g) => g.id || g.people.length);

  return (
    <main className="screen">
      <Top back="/organise" backLabel="Organise" title="People and codes" sub="Codes go out as a WhatsApp link" />
      <div style={{ flex: 1, padding: "0 16px 16px" }}>
        {loadError && <p role="alert" className="error">{loadError}</p>}
        {error && <p role="alert" className="error">{error}</p>}
        {!people && !loadError && <p className="muted" style={{ marginTop: 16 }}>Loading…</p>}
        {people && groups.map((g) => (
          <section key={g.id || "none"} style={{ marginTop: 16 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <h2 className="cond" style={{ fontSize: 32, lineHeight: 1.05 }}>{g.name}</h2>
              {g.id && <button className="btn btn-outline" style={{ flex: "none", fontSize: 15 }} onClick={() => setOpen({ kind: "team", id: g.id })} aria-label={`Change ${g.name}`}>Change</button>}
            </div>
            {g.people.length === 0 && <p className="note-small" style={{ margin: "4px 0 8px" }}>Nobody in this team yet.</p>}
            {g.people.map((p) => {
              const isMe = p.id === viewer.id;
              const label = p.has_code || p.code_used_at ? (p.code_used_at ? "New code" : "Resend") : "Send code";
              return (
                <div key={p.id} className="row" style={{ minHeight: 72, justifyContent: "space-between" }}>
                  <button className="linkish" style={{ minHeight: 60, flex: 1 }} onClick={() => setOpen({ kind: "person", id: p.id })}>
                    <span style={{ display: "block", fontSize: 19, fontWeight: 700 }}>{isMe ? "You" : p.name}</span>
                    <span style={{ color: "var(--grey)" }}>{statusLine(p, isMe)}</span>
                  </button>
                  <button
                    className={`btn ${label === "Send code" ? "btn-blue" : "btn-outline"}`}
                    style={{ flex: "none", height: 52, fontSize: 17, minWidth: 110 }}
                    disabled={busyId === p.id}
                    onClick={() => issue(p)}
                  >
                    {busyId === p.id ? "Making…" : label}
                  </button>
                </div>
              );
            })}
          </section>
        ))}
        {people && <p className="note-small" style={{ marginTop: 16 }}>Tap a name to rename, move or delete. A code is shown once. Making a new one cancels the old one.</p>}
      </div>
      <div className="actionbar" style={{ background: "var(--white)", borderTop: "2px solid var(--ink)" }}>
        <button className="btn btn-ink" style={{ flex: 1, width: "auto", height: 54 }} onClick={() => setOpen({ kind: "add-climbers", team: state.teams[0]?.id ?? "" })}>Add climbers</button>
        <button className="btn btn-outline" style={{ flex: 1, height: 54, fontSize: 19 }} onClick={() => setOpen({ kind: "add-team" })}>Add a team</button>
      </div>

      {open?.kind === "code" && <CodeSheet issued={open.issued} onClose={close} />}
      {open?.kind === "person" && people && (
        <PersonSheet person={people.find((p) => p.id === open.id)!} isMe={open.id === viewer.id} teams={state.teams} onClose={close} onDone={() => { close(); load(); }} />
      )}
      {open?.kind === "team" && (
        <TeamSheet team={state.teams.find((t) => t.id === open.id)!} members={(people ?? []).filter((p) => p.team_id === open.id).length} onClose={close} />
      )}
      {open?.kind === "add-climbers" && <AddClimbersSheet teams={state.teams} initialTeam={open.team} onClose={close} onDone={() => { close(); load(); }} />}
      {open?.kind === "add-team" && <AddTeamSheet onClose={close} />}
    </main>
  );
}

function CodeSheet({ issued, onClose }: { issued: Issued; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(issued.link);
      setCopied(true);
    } catch {
      window.prompt("Copy this link", issued.link);
    }
  }
  return (
    <Sheet title={issued.self ? "Your new code" : `Code for ${issued.name}`} onClose={onClose}>
      <div className="cond" style={{ fontSize: 52, letterSpacing: 2, textAlign: "center", background: "var(--yellow)", borderRadius: 10, padding: "10px 0" }}>{issued.code}</div>
      <p style={{ margin: 0, lineHeight: 1.35 }}>
        This is the only time you&apos;ll see it. {issued.self ? "You've been signed out everywhere, so open the link on each phone you use." : `Send the link to ${issued.name}. Tapping it signs them in.`}
      </p>
      <a href={issued.whatsapp} target="_blank" rel="noopener noreferrer" className="btn btn-blue">Open WhatsApp</a>
      <button className="btn btn-outline" style={{ height: 50 }} onClick={copy}>{copied ? "Link copied" : "Copy the link"}</button>
      {issued.self && <a href={issued.link} className="btn btn-ink">Sign this phone back in</a>}
    </Sheet>
  );
}

function PersonSheet({ person, isMe, teams, onClose, onDone }: {
  person: PersonStatus; isMe: boolean; teams: { id: string; name: string }[]; onClose: () => void; onDone: () => void;
}) {
  const [name, setName] = useState(person.name);
  const [team, setTeam] = useState(person.team_id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await admin(`/api/admin/climbers/${person.id}`, "PATCH", { name, team_id: team || null });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onDone();
  }
  async function remove() {
    if (!window.confirm(`Delete ${person.name}? Their code stops working.`)) return;
    setBusy(true);
    const r = await admin(`/api/admin/climbers/${person.id}`, "DELETE");
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onDone();
  }
  const moving = team !== (person.team_id ?? "") && person.has_climbs;

  return (
    <Sheet title={isMe ? "You" : person.name} onClose={onClose}>
      <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <label className="field-label">Name<input className="field" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} required /></label>
        <label className="field-label">
          Team
          <select className="field" value={team} onChange={(e) => setTeam(e.target.value)}>
            <option value="">No team</option>
            {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        {moving && <p className="note-small" style={{ margin: 0 }}>Their climbs move with them, so both teams&apos; scores change.</p>}
        {error && <p role="alert" className="error" style={{ margin: 0 }}>{error}</p>}
        <button type="submit" className="btn btn-ink" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      </form>
      {isMe ? null : person.has_climbs ? (
        <p className="note-small" style={{ margin: 0 }}>{person.name} has logged climbs, so they can&apos;t be deleted. You can rename or move them.</p>
      ) : (
        <button className="btn btn-danger" onClick={remove} disabled={busy}>Delete {person.name}</button>
      )}
    </Sheet>
  );
}

function TeamSheet({ team, members, onClose }: { team: { id: string; name: string }; members: number; onClose: () => void }) {
  const [name, setName] = useState(team.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await admin(`/api/admin/teams/${team.id}`, "PATCH", { name });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onClose();
  }
  async function remove() {
    if (!window.confirm(`Delete the team ${team.name}?`)) return;
    setBusy(true);
    const r = await admin(`/api/admin/teams/${team.id}`, "DELETE");
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onClose();
  }
  return (
    <Sheet title={team.name} onClose={onClose}>
      <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <label className="field-label">Team name<input className="field" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} required /></label>
        {error && <p role="alert" className="error" style={{ margin: 0 }}>{error}</p>}
        <button type="submit" className="btn btn-ink" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      </form>
      {members ? (
        <p className="note-small" style={{ margin: 0 }}>Move its {members === 1 ? "climber" : `${members} climbers`} out before deleting the team.</p>
      ) : (
        <button className="btn btn-danger" onClick={remove} disabled={busy}>Delete this team</button>
      )}
    </Sheet>
  );
}

function AddClimbersSheet({ teams, initialTeam, onClose, onDone }: { teams: { id: string; name: string }[]; initialTeam: string; onClose: () => void; onDone: () => void }) {
  const [names, setNames] = useState("");
  const [team, setTeam] = useState(initialTeam);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const list = names.split("\n").map((n) => n.trim()).filter(Boolean);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await admin("/api/admin/climbers", "POST", { names: list, team_id: team || null });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onDone();
  }
  return (
    <Sheet title="Add climbers" onClose={onClose}>
      <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <label className="field-label">
          Names, one per line
          <textarea className="field" value={names} onChange={(e) => setNames(e.target.value)} autoCapitalize="words" />
        </label>
        <label className="field-label">
          Team
          <select className="field" value={team} onChange={(e) => setTeam(e.target.value)}>
            <option value="">No team yet</option>
            {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        {error && <p role="alert" className="error" style={{ margin: 0 }}>{error}</p>}
        <button type="submit" className="btn btn-ink" disabled={busy || !list.length}>
          {busy ? "Adding…" : list.length > 1 ? `Add ${list.length} climbers` : "Add climber"}
        </button>
        <p className="note-small" style={{ margin: 0 }}>Then tap Send code next to each name.</p>
      </form>
    </Sheet>
  );
}

function AddTeamSheet({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await admin("/api/admin/teams", "POST", { name });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onClose();
  }
  return (
    <Sheet title="Add a team" onClose={onClose}>
      <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <label className="field-label">Team name<input className="field" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} required autoFocus /></label>
        {error && <p role="alert" className="error" style={{ margin: 0 }}>{error}</p>}
        <button type="submit" className="btn btn-ink" disabled={busy}>{busy ? "Adding…" : "Add team"}</button>
      </form>
    </Sheet>
  );
}
