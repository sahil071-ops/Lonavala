import { rpc } from "@/lib/rpc";
import { ok, organiserContext } from "@/lib/server/http";

export type PersonStatus = {
  id: string;
  name: string;
  role: "climber" | "organiser";
  team_id: string | null;
  has_code: boolean;
  code_issued_at: string | null;
  code_used_at: string | null;
  has_climbs: boolean;
};

export async function GET() {
  const c = await organiserContext();
  if ("error" in c) return c.error;
  return ok({ people: await rpc<PersonStatus[]>("admin_people", { p_event: c.state.event.id }) });
}
