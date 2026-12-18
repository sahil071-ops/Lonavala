import "server-only";
import { NextResponse } from "next/server";
import { getViewer, type Viewer } from "./auth";
import { loadState } from "./state";
import type { EventState } from "../standings";

export function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });
}

export function ok(body: unknown) {
  return NextResponse.json(body, { headers: { "cache-control": "no-store" } });
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

/** Signed in, and the event exists. Otherwise a ready error response. */
export async function context(): Promise<{ viewer: Viewer; state: EventState } | { error: NextResponse }> {
  const viewer = await getViewer();
  if (!viewer) return { error: fail(401, "Sign in again") };
  const state = await loadState();
  if (!state || state.event.id !== viewer.event_id) return { error: fail(409, "No event") };
  return { viewer, state };
}
