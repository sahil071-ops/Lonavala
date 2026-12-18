"use client";
import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { AppGate } from "@/components/AppGate";
import { Nav } from "@/components/Nav";
import { OutboxBar } from "@/components/OutboxBar";
import { loggingOpen } from "@/lib/rules";
import { wallCrags } from "@/lib/views";
import type { Snapshot } from "@/lib/client/store";
import { Wall } from "./Wall";

export function WallScreen() {
  return <AppGate>{(snap) => <WallView snap={snap} />}</AppGate>;
}

function WallView({ snap }: { snap: Snapshot }) {
  const sp = useSearchParams();
  const crags = useMemo(() => wallCrags(snap.state, snap.viewer), [snap]);
  const route = sp.get("route");
  return (
    <main className="screen wide" style={{ height: "100dvh", minHeight: 0, overflow: "hidden" }}>
      <OutboxBar />
      <Wall crags={crags} initialCrag={sp.get("crag") ?? undefined} initialRoute={route ? Number(route) : undefined} loggingOpen={loggingOpen(snap.state.event, new Date())} />
      <Nav current="wall" />
    </main>
  );
}
