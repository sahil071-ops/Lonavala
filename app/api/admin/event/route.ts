import { rpc } from "@/lib/rpc";
import { dbWrite, fail, ok, organiserContext, readJson } from "@/lib/server/http";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Name, dates and the logging deadline. Times arrive as ISO strings.
export async function PATCH(req: Request) {
  const c = await organiserContext();
  if ("error" in c) return c.error;
  const b = ((await readJson(req)) ?? {}) as Record<string, unknown>;
  const p: Record<string, string> = {};
  if ("name" in b) {
    const name = String(b.name ?? "").trim();
    if (!name || name.length > 80) return fail(400, "Give the event a name of up to 80 characters");
    p.name = name;
  }
  for (const k of ["starts_on", "ends_on"]) {
    if (!(k in b)) continue;
    const v = String(b[k] ?? "");
    if (v && !DATE.test(v)) return fail(400, "Dates look like 2027-01-09");
    p[k] = v;
  }
  if (p.starts_on && p.ends_on && p.ends_on < p.starts_on) return fail(400, "The end is before the start");
  if ("logging_deadline" in b) {
    const v = String(b.logging_deadline ?? "");
    if (v && Number.isNaN(new Date(v).getTime())) return fail(400, "That deadline isn't a time");
    p.logging_deadline = v ? new Date(v).toISOString() : "";
  }
  const r = await dbWrite(() => rpc("update_event", { p_event: c.state.event.id, p, p_actor: c.viewer.id }));
  return r.ok ? ok({}) : r.error;
}
