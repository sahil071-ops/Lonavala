"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { OrganiserGate } from "@/components/OrganiserGate";
import { Top } from "@/components/Top";
import type { Snapshot } from "@/lib/client/store";
import { admin } from "@/lib/client/admin";
import { shrinkPhoto } from "@/lib/client/photo";
import { hardestGrade, routeLeadValue } from "@/lib/standings";
import { formatPoints } from "@/lib/scoring";

export function RoutesScreen() {
  return <OrganiserGate>{(snap) => <RoutesView snap={snap} />}</OrganiserGate>;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function RoutesView({ snap }: { snap: Snapshot }) {
  const { state } = snap;
  const config = state.event.scoring;
  const sp = useSearchParams();
  const router = useRouter();
  const crag = state.crags.find((c) => c.slug === sp.get("crag")) ?? state.crags[0];
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [photoNote, setPhotoNote] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  if (!crag) return <main className="screen"><Top back="/organise" backLabel="Organise" title="Routes and scoring" /><p style={{ padding: 16 }}>No crags yet.</p></main>;
  const multiplier = Number(crag.multiplier);

  async function run(key: string, fn: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(key);
    setError("");
    const r = await fn();
    setBusy("");
    if (!r.ok) setError(r.error ?? "Couldn't save");
  }

  const step = (d: number) => {
    const next = round1(Math.min(5, Math.max(0.5, multiplier + d)));
    if (next !== multiplier) run("mult", () => admin(`/api/admin/crags/${crag.id}`, "PATCH", { multiplier: next }));
  };

  async function replacePhoto(file: File) {
    setPhotoNote("");
    await run("photo", async () => {
      let body;
      try {
        body = await shrinkPhoto(file);
      } catch (e) {
        return { ok: false, error: (e as Error).message };
      }
      const r = await admin(`/api/admin/crags/${crag.id}/photo`, "POST", body);
      if (r.ok) setPhotoNote("New photo saved. Check each route's line still sits on the rock, and redraw any that don't.");
      return r;
    });
  }

  const routes = [...crag.routes].sort((a, b) => a.number - b.number);

  return (
    <main className="screen">
      <Top back="/organise" backLabel="Organise" title="Routes and scoring" sub="Any change rescores every climb" />
      <div style={{ flex: 1, padding: "12px 16px 16px" }}>
        <div role="tablist" style={{ display: "grid", gridTemplateColumns: `repeat(${state.crags.length}, 1fr)`, gap: 8 }}>
          {state.crags.map((c) => (
            <button
              key={c.id}
              role="tab"
              aria-selected={c.id === crag.id}
              className="pill"
              style={{ background: c.id === crag.id ? "var(--yellow)" : "var(--white)", color: "var(--ink)", fontSize: 16, padding: "0 4px", minHeight: 48 }}
              onClick={() => router.replace(`/organise/routes?crag=${c.slug}`)}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 0", borderBottom: "2px solid var(--ink)" }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 19, fontWeight: 700 }}>Crag multiplier</div>
            <div className="note-small">Higher for a harder approach</div>
          </div>
          <button className="btn btn-outline" style={{ width: 52, height: 52, fontSize: 26 }} aria-label="Lower the multiplier" disabled={!!busy || multiplier <= 0.5} onClick={() => step(-0.1)}>−</button>
          <span className="cond" style={{ fontSize: 30, minWidth: 64, textAlign: "center" }} aria-live="polite">×{multiplier}</span>
          <button className="btn btn-outline" style={{ width: 52, height: 52, fontSize: 26 }} aria-label="Raise the multiplier" disabled={!!busy || multiplier >= 5} onClick={() => step(0.1)}>+</button>
        </div>

        {error && <p role="alert" className="error">{error}</p>}

        {routes.map((r) => (
          <div key={r.id} className="row" style={{ minHeight: 64 }}>
            <span className="cond" style={{ width: 58, fontSize: 24, flex: "none" }}>{hardestGrade(config, r)}</span>
            <Link href={`/organise/routes/edit?route=${r.id}`} style={{ flex: 1, minHeight: 60, display: "flex", alignItems: "center", fontSize: 18, fontWeight: 600, textDecoration: "none" }}>
              <span>
                {r.number}. {r.name}
                {r.pitches.length > 1 && <span className="note-small" style={{ display: "block" }}>{r.pitches.length} pitches</span>}
              </span>
            </Link>
            <span className="cond" style={{ fontSize: 26, flex: "none" }}>{formatPoints(routeLeadValue(config, r, crag))}</span>
            <button
              className="btn"
              aria-pressed={r.is_open}
              aria-label={`${r.name} is ${r.is_open ? "open" : "closed"}. Tap to ${r.is_open ? "close" : "open"} it.`}
              style={{ flex: "none", width: 88, height: 48, fontSize: 17, border: "2px solid var(--ink)", background: r.is_open ? "var(--yellow)" : "#c9d0d6", color: "var(--ink)" }}
              disabled={busy === r.id}
              onClick={() => run(r.id, () => admin(`/api/admin/routes/${r.id}`, "PATCH", { is_open: !r.is_open }))}
            >
              {r.is_open ? "Open" : "Closed"}
            </button>
          </div>
        ))}
        <p className="note-small" style={{ marginTop: 12 }}>Points are for a lead with no rests. Tap a route to change it or draw its line. A closed route can&apos;t be logged.</p>

        <div style={{ marginTop: 8 }}>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) replacePhoto(f); }} />
          <button className="btn btn-outline" style={{ width: "100%", height: 50 }} disabled={!!busy} onClick={() => fileRef.current?.click()}>
            {busy === "photo" ? "Uploading…" : `Replace the ${crag.name} photo`}
          </button>
          {photoNote && <p className="note-small" role="status">{photoNote}</p>}
        </div>
      </div>
      <div className="actionbar" style={{ background: "var(--white)", borderTop: "2px solid var(--ink)" }}>
        <Link href={`/organise/routes/edit?crag=${crag.slug}`} className="btn btn-outline" style={{ flex: 1, height: 54, fontSize: 19 }}>Add a route</Link>
        <Link href="/organise/scoring" className="btn btn-outline" style={{ flex: 1, height: 54, fontSize: 19 }}>Points per grade</Link>
      </div>
    </main>
  );
}
