"use client";
import Link from "next/link";
import { AppGate } from "./AppGate";
import type { Snapshot } from "@/lib/client/store";

/** Organiser screens. Everyone else gets a short note (the server refuses them too). */
export function OrganiserGate({ children }: { children: (snap: Snapshot) => React.ReactNode }) {
  return (
    <AppGate>
      {(snap) =>
        snap.viewer.role === "organiser" ? (
          children(snap)
        ) : (
          <main className="screen" style={{ padding: 20, gap: 12 }}>
            <h1 className="cond" style={{ fontSize: 40 }}>Organisers only</h1>
            <Link href="/me" className="btn btn-ink">My climbs</Link>
          </main>
        )
      }
    </AppGate>
  );
}
