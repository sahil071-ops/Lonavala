// What the "after you log" screen says. Only claims a pass or a rank change that happened.
import { formatPoints, ordinal } from "./scoring";

type Ranked = { id: string; name: string; points: number; rank: number };

function soleLeader(list: Ranked[], id: string) {
  const me = list.find((x) => x.id === id);
  return !!me && me.rank === 1 && !list.some((x) => x.id !== id && x.rank === 1);
}

export function rankMessage(o: {
  before: { climbers: Ranked[]; teams: Ranked[] };
  after: { climbers: Ranked[]; teams: Ranked[] };
  focusId: string;
  focusName: string;
  you: boolean;
  viewerId: string;
  teamId: string | null;
}): { headline: string; body: string } {
  const { before, after, focusId, you } = o;
  const name = you ? "You" : o.focusName;
  const verb = (plural: string, single: string) => (you ? plural : single);
  const cb = before.climbers.find((c) => c.id === focusId)!;
  const ca = after.climbers.find((c) => c.id === focusId)!;
  const n = after.climbers.length;
  const tookLead = (b: Ranked[], a: Ranked[], id: string) => soleLeader(a, id) && !soleLeader(b, id);

  let headline = "";
  if (o.teamId && after.teams.length > 1) {
    const tb = before.teams.find((t) => t.id === o.teamId);
    const ta = after.teams.find((t) => t.id === o.teamId);
    if (tb && ta) {
      if (tookLead(before.teams, after.teams, ta.id)) headline = `${ta.name} take the lead`;
      else if (ta.rank < tb.rank) headline = `${ta.name} up to ${ordinal(ta.rank)}`;
    }
  }
  const climberLead = tookLead(before.climbers, after.climbers, focusId);
  if (!headline) {
    if (climberLead) headline = `${name} ${verb("take", "takes")} the lead`;
    else if (ca.rank < cb.rank) headline = `${name} ${verb("move", "moves")} up to ${ordinal(ca.rank)}`;
    else headline = `${ordinal(ca.rank)} of ${n} climbers`;
  }

  const lines: string[] = [];
  // Everyone who was strictly ahead before and is strictly behind now. Name the closest.
  const passed = before.climbers
    .filter((x) => x.id !== focusId && x.rank < cb.rank)
    .map((x) => after.climbers.find((y) => y.id === x.id)!)
    .filter((x) => x && x.rank > ca.rank)
    .sort((a, b) => b.points - a.points);
  if (passed[0]) {
    const who = passed[0].id === o.viewerId ? "you" : passed[0].name;
    lines.push(`${name} passed ${who} by ${formatPoints(ca.points - passed[0].points)} points.`);
  }
  const subject = you ? "You're" : `${o.focusName} is`;
  if (ca.rank < cb.rank) lines.push(`${subject} now ${ordinal(ca.rank)} of ${n} climbers, up from ${ordinal(cb.rank)}.`);
  else lines.push(`${subject} ${ordinal(ca.rank)} of ${n} climbers on ${formatPoints(ca.points)} points.`);
  const ahead = after.climbers.filter((x) => x.rank < ca.rank).sort((a, b) => a.points - b.points)[0];
  if (ahead) lines.push(`${formatPoints(ahead.points - ca.points)} behind ${ahead.id === o.viewerId ? "you" : ahead.name}.`);

  return { headline, body: lines.join(" ") };
}
