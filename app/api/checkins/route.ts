import { rpc } from "@/lib/rpc";
import { checkCheckin } from "@/lib/rules";
import { context, fail, ok, readJson } from "@/lib/server/http";

export async function POST(req: Request) {
  const c = await context();
  if ("error" in c) return c.error;
  const body = await readJson(req);
  const dup = c.state.checkins.find((k) => k.client_id === (body as { client_id?: string } | null)?.client_id);
  if (dup) return ok({ id: dup.id });
  const r = checkCheckin(c.state, c.viewer, body, new Date());
  if (!r.ok) return fail(r.status, r.error);
  const id = await rpc<string>("add_checkin", { p: { ...r.value, climber_id: c.viewer.id } });
  return ok({ id });
}
