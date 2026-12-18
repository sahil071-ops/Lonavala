import { rpc } from "@/lib/rpc";
import { dbWrite, fail, ok, organiserContext, readJson } from "@/lib/server/http";

type P = { params: Promise<{ id: string }> };

// Rename or move. Moving takes the climber's points to the new team.
export async function PATCH(req: Request, { params }: P) {
  const c = await organiserContext();
  if ("error" in c) return c.error;
  const { id } = await params;
  if (!c.state.climbers.some((x) => x.id === id)) return fail(404, "Unknown climber");
  const body = ((await readJson(req)) ?? {}) as { name?: unknown; team_id?: unknown };
  const patch: Record<string, unknown> = {};
  if ("name" in body) {
    const name = String(body.name ?? "").trim();
    if (!name || name.length > 40) return fail(400, "Names are up to 40 characters");
    patch.name = name;
  }
  if ("team_id" in body) {
    const t = body.team_id ? String(body.team_id) : "";
    if (t && !c.state.teams.some((x) => x.id === t)) return fail(400, "Unknown team");
    patch.team_id = t;
  }
  const r = await dbWrite(() => rpc("update_climber", { p_climber: id, p: patch, p_actor: c.viewer.id }));
  return r.ok ? ok({ id }) : r.error;
}

// Only someone with nothing logged can be deleted.
export async function DELETE(_req: Request, { params }: P) {
  const c = await organiserContext();
  if ("error" in c) return c.error;
  const { id } = await params;
  if (id === c.viewer.id) return fail(400, "You can't delete yourself");
  if (!c.state.climbers.some((x) => x.id === id)) return fail(404, "Unknown climber");
  const r = await dbWrite(() => rpc("delete_climber", { p_climber: id, p_actor: c.viewer.id }));
  return r.ok ? ok({ id }) : r.error;
}
