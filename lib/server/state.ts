import "server-only";
import { cache } from "react";
import { rpc } from "../rpc";
import type { EventState } from "../standings";

/** The whole event as one document. Cached for the length of one request. */
export const loadState = cache(async (): Promise<EventState | null> => {
  const s = await rpc<EventState | null>("event_state", {});
  if (!s || !s.event) return null;
  for (const c of s.crags) c.multiplier = Number(c.multiplier);
  return s;
});
