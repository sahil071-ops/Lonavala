import { rpc } from "@/lib/rpc";
import { fail, ok, organiserContext, readJson } from "@/lib/server/http";

// { locked: true } locks the results for everyone; { locked: false } reopens logging.
export async function POST(req: Request) {
  const c = await organiserContext();
  if ("error" in c) return c.error;
  const b = (await readJson(req)) as { locked?: unknown } | null;
  if (typeof b?.locked !== "boolean") return fail(400, "Say whether to lock");
  await rpc("set_lock", { p_event: c.state.event.id, p_locked: b.locked, p_actor: c.viewer.id });
  return ok({ locked: b.locked });
}
