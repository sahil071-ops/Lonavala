import { rpc } from "@/lib/rpc";
import { checkRoute } from "@/lib/admin";
import { dbWrite, fail, ok, organiserContext, readJson } from "@/lib/server/http";

export async function POST(req: Request) {
  const c = await organiserContext();
  if ("error" in c) return c.error;
  const r = checkRoute(await readJson(req), c.state, true);
  if (!r.ok) return fail(400, r.error);
  const w = await dbWrite(() => rpc<string>("save_route", { p: r.value, p_actor: c.viewer.id }));
  return w.ok ? ok({ id: w.value }) : w.error;
}
