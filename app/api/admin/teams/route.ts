import { rpc } from "@/lib/rpc";
import { dbWrite, fail, ok, organiserContext, readJson } from "@/lib/server/http";

export async function POST(req: Request) {
  const c = await organiserContext();
  if ("error" in c) return c.error;
  const name = String(((await readJson(req)) as { name?: unknown } | null)?.name ?? "").trim();
  if (!name || name.length > 40) return fail(400, "Give the team a name of up to 40 characters");
  const r = await dbWrite(() => rpc<string>("create_team", { p_event: c.state.event.id, p_name: name }));
  return r.ok ? ok({ id: r.value }) : r.error;
}
