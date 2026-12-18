import { rpc } from "@/lib/rpc";
import { dbWrite, fail, ok, organiserContext, readJson } from "@/lib/server/http";

type P = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: P) {
  const c = await organiserContext();
  if ("error" in c) return c.error;
  const { id } = await params;
  if (!c.state.teams.some((t) => t.id === id)) return fail(404, "Unknown team");
  const name = String(((await readJson(req)) as { name?: unknown } | null)?.name ?? "").trim();
  if (!name || name.length > 40) return fail(400, "Give the team a name of up to 40 characters");
  const r = await dbWrite(() => rpc("rename_team", { p_team: id, p_name: name, p_actor: c.viewer.id }));
  return r.ok ? ok({ id }) : r.error;
}

export async function DELETE(_req: Request, { params }: P) {
  const c = await organiserContext();
  if ("error" in c) return c.error;
  const { id } = await params;
  if (!c.state.teams.some((t) => t.id === id)) return fail(404, "Unknown team");
  const r = await dbWrite(() => rpc("delete_team", { p_team: id, p_actor: c.viewer.id }));
  return r.ok ? ok({ id }) : r.error;
}
