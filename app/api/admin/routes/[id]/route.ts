import { rpc } from "@/lib/rpc";
import { checkRoute } from "@/lib/admin";
import { dbWrite, fail, ok, organiserContext, readJson } from "@/lib/server/http";

// Change any route fields: details, grades, open or closed, the drawn line.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await organiserContext();
  if ("error" in c) return c.error;
  const { id } = await params;
  const body = ((await readJson(req)) ?? {}) as Record<string, unknown>;
  const r = checkRoute({ ...body, id }, c.state, false);
  if (!r.ok) return fail(400, r.error);
  const w = await dbWrite(() => rpc<string>("save_route", { p: r.value, p_actor: c.viewer.id }));
  return w.ok ? ok({ id }) : w.error;
}
