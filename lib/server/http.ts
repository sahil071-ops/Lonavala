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

/** Signed in as an organiser. Everything under /api/admin uses this. */
export async function organiserContext(): Promise<{ viewer: Viewer; state: EventState } | { error: NextResponse }> {
  const c = await context();
  if ("error" in c) return c;
  if (c.viewer.role !== "organiser") return { error: fail(403, "Only the organiser can do that") };
  return c;
}

/** Run a database change; turn a refusal raised in SQL into a 409 with its message. */
export async function dbWrite<T>(fn: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: NextResponse }> {
  try {
    return { ok: true, value: await fn() };
  } catch (e) {
    const msg = e instanceof Error ? e.message.replace(/^[a-z_]+: /, "") : "Couldn't save";
    if (/duplicate key/.test(msg)) return { ok: false, error: fail(409, "That name or number is already taken") };
    return { ok: false, error: fail(409, msg) };
  }
}
