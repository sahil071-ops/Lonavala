import { rpc } from "@/lib/rpc";
import { dbWrite, fail, ok, organiserContext, readJson } from "@/lib/server/http";

// Add climbers, one name each. They get codes separately, from People and codes.
export async function POST(req: Request) {
  const c = await organiserContext();
  if ("error" in c) return c.error;
  const body = (await readJson(req)) as { names?: unknown; team_id?: unknown } | null;
  const names = (Array.isArray(body?.names) ? body.names : []).map((n) => String(n).trim()).filter(Boolean);
  if (!names.length) return fail(400, "Add at least one name");
  if (names.length > 50 || names.some((n) => n.length > 40)) return fail(400, "Up to 50 names of up to 40 characters");
  const teamId = body?.team_id ? String(body.team_id) : null;
  if (teamId && !c.state.teams.some((t) => t.id === teamId)) return fail(400, "Unknown team");
  const ids: string[] = [];
  for (const name of names) {
    const r = await dbWrite(() => rpc<string>("create_climber", { p_event: c.state.event.id, p_team: teamId, p_name: name, p_role: "climber", p_code_hash: null }));
    if (!r.ok) return r.error;
    ids.push(r.value);
  }
  return ok({ ids });
}
