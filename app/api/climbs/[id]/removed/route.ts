import { rpc } from "@/lib/rpc";
import { checkRemove } from "@/lib/rules";
import { context, fail, ok, readJson } from "@/lib/server/http";

// Body { removed: true } removes the climb; { removed: false } puts it back.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await context();
  if ("error" in c) return c.error;
  const { id } = await params;
  const climb = c.state.climbs.find((x) => x.id === id);
  if (!climb) return fail(404, "That climb doesn't exist");
  const body = (await readJson(req)) as { removed?: unknown } | null;
  if (typeof body?.removed !== "boolean") return fail(400, "Say whether to remove it");
  const err = checkRemove(c.state, c.viewer, climb, new Date());
  if (err) return fail(403, err);
  await rpc("set_climb_removed", { p_climb: id, p_actor: c.viewer.id, p_removed: body.removed });
  return ok({ id, removed: body.removed });
}
