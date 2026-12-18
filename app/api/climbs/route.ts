import { rpc } from "@/lib/rpc";
import { checkClimb } from "@/lib/rules";
import { context, fail, ok, readJson } from "@/lib/server/http";

export async function POST(req: Request) {
  const c = await context();
  if ("error" in c) return c.error;
  const body = (await readJson(req)) as { client_id?: string; route_id?: string } | null;

  // A retry of a climb we already saved: answer as before, whatever the time now.
  const dup = c.state.climbs.find((x) => x.client_id === body?.client_id);
  if (dup) return ok({ id: dup.id });

  const r = checkClimb(c.state, c.viewer, body, new Date());
  if (!r.ok) return fail(r.status, r.error);
  const id = await rpc<string>("log_climb", {
    p: {
      event_id: c.state.event.id,
      team_id: r.teamId,
      route_id: body!.route_id,
      logged_by: c.viewer.id,
      climbed_at: r.climbedAt,
      note: r.note,
      client_id: body!.client_id,
      results: r.results,
    },
  });
  return ok({ id });
}
