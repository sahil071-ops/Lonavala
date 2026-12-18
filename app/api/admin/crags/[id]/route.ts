import { rpc } from "@/lib/rpc";
import { fail, ok, organiserContext, readJson } from "@/lib/server/http";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await organiserContext();
  if ("error" in c) return c.error;
  const { id } = await params;
  if (!c.state.crags.some((x) => x.id === id)) return fail(404, "Unknown crag");
  const b = ((await readJson(req)) ?? {}) as { multiplier?: unknown; name?: unknown };
  const p: Record<string, unknown> = {};
  if ("multiplier" in b) {
    const m = Number(b.multiplier);
    if (!Number.isFinite(m) || m < 0.5 || m > 5) return fail(400, "The multiplier must be from 0.5 to 5");
    p.multiplier = Math.round(m * 100) / 100;
  }
  if ("name" in b) {
    const name = String(b.name ?? "").trim();
    if (!name || name.length > 40) return fail(400, "Give the crag a name");
    p.name = name;
  }
  await rpc("update_crag", { p_crag: id, p, p_actor: c.viewer.id });
  return ok({ id });
}
