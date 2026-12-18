import { rpc } from "@/lib/rpc";
import { checkClimb } from "@/lib/rules";
import { context, fail, ok, readJson } from "@/lib/server/http";

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await context();
  if ("error" in c) return c.error;
  const { id } = await params;
  const climb = c.state.climbs.find((x) => x.id === id);
  if (!climb) return fail(404, "That climb doesn't exist");
  const r = checkClimb(c.state, c.viewer, await readJson(req), new Date(), climb);
  if (!r.ok) return fail(r.status, r.error);
  await rpc("edit_climb", { p_climb: id, p_actor: c.viewer.id, p: { note: r.note, results: r.results } });
  return ok({ id });
}
