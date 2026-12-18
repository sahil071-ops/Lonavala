"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { fitLine } from "@/lib/line";
import type { Point } from "@/lib/standings";

type Share = { points: string; route: string; desc: string; done: string; line: Point[] | null };

export function LoggedActions({ climbId, removed, logHref, share }: { climbId: string; removed: boolean; logHref: string; share: Share }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function undo() {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/climbs/${climbId}/removed`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ removed: true }) }).catch(() => null);
    if (res?.ok) {
      router.replace(logHref);
      router.refresh();
      return;
    }
    const body = await res?.json().catch(() => ({}));
    setError(body?.error ?? "No signal. The climb still counts. Try again.");
    setBusy(false);
  }

  async function shareImage() {
    setError("");
    try {
      const blob = await drawCard(share);
      const file = new File([blob], "climb.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: `+${share.points} on ${share.route}` });
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "climb.png";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setError("Couldn't make the picture on this phone.");
    }
  }

  return (
    <>
      {error && <p role="alert" className="error" style={{ margin: 0 }}>{error}</p>}
      {!removed && <button className="btn btn-yellow" style={{ marginTop: "auto" }} onClick={shareImage}>Share on WhatsApp</button>}
      <div style={{ marginTop: removed ? "auto" : 0, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
        {removed ? (
          <Link href={logHref} className="btn btn-outline-light">Log it again</Link>
        ) : (
          <button className="btn btn-outline-light" onClick={undo} disabled={busy}>{busy ? "Undoing…" : "Undo"}</button>
        )}
        <Link href="/board" className="btn btn-outline-light">See the board</Link>
      </div>
      <Link href="/" className="btn btn-outline-light" style={{ border: 0, height: 44, fontSize: 16, textDecoration: "underline" }}>Back to the wall</Link>
    </>
  );
}

async function drawCard(s: Share): Promise<Blob> {
  const W = 1080, H = 1350, k = W / 390;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  await Promise.all([
    document.fonts.load(`700 100px "Barlow Condensed"`),
    document.fonts.load(`700 40px "Barlow"`),
    document.fonts.load(`600 40px "Barlow"`),
  ]).catch(() => {});

  g.fillStyle = "#e4ff3a";
  g.fillRect(0, 0, W, H);

  const pts = fitLine(s.line, { x: 250 * k, y: 40 * k, w: 120 * k, h: H - 80 * k });
  g.strokeStyle = "#14171a";
  g.lineWidth = 16 * k;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();

  g.fillStyle = "#14171a";
  g.textBaseline = "alphabetic";
  g.font = `700 ${19 * k}px Barlow, sans-serif`;
  g.fillText("Climb logged", 20 * k, 48 * k);
  g.font = `700 ${200 * k}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  g.fillText(`+${s.points}`, 14 * k, 215 * k, 330 * k);
  g.font = `700 ${44 * k}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  wrap(g, s.route, 20 * k, 275 * k, 240 * k, 42 * k);
  g.font = `600 ${18 * k}px Barlow, sans-serif`;
  wrap(g, s.desc, 20 * k, 340 * k, 230 * k, 24 * k);
  g.fillText(s.done, 20 * k, H - 24 * k);

  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("no blob"))), "image/png"));
}

function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number) {
  const words = text.split(" ");
  let line = "";
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (g.measureText(t).width > maxW && line) {
      g.fillText(line, x, y);
      y += lh;
      line = w;
    } else line = t;
  }
  if (line) g.fillText(line, x, y);
}
