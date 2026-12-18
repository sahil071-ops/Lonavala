import { rpc } from "@/lib/rpc";
import { checkScoring, usedGrades } from "@/lib/admin";
import { fail, ok, organiserContext, readJson } from "@/lib/server/http";

// Replace the points table. Scores are never stored, so every climb is rescored at once.
export async function PUT(req: Request) {
  const c = await organiserContext();
  if ("error" in c) return c.error;
  const r = checkScoring(await readJson(req), usedGrades(c.state));
  if (!r.ok) return fail(400, r.error);
  await rpc("update_scoring", { p_event: c.state.event.id, p_scoring: r.value, p_actor: c.viewer.id });
  return ok({});
}
