import { requireViewer } from "@/lib/server/auth";
import { loadState } from "@/lib/server/state";
import { computeStandings } from "@/lib/standings";
import { formatPoints } from "@/lib/scoring";
import { Nav } from "@/components/Nav";
import { NoEvent } from "@/components/NoEvent";
import { Board, type BoardData } from "./Board";

export default async function BoardPage() {
  const viewer = await requireViewer();
  const state = await loadState();
  if (!state) return <NoEvent />;
  const s = computeStandings(state);
  const byId = new Map(s.climbers.map((c) => [c.id, c]));
  const teamName = new Map(state.teams.map((t) => [t.id, t.name]));

  const data: BoardData = {
    viewerId: viewer.id,
    teams: s.teams.map((t) => ({
      id: t.id,
      name: t.name,
      rank: t.rank,
      points: formatPoints(t.points),
      raw: t.points,
      members: t.climberIds
        .map((id) => byId.get(id)!)
        .sort((a, b) => b.points - a.points)
        .map((c) => ({ id: c.id, name: c.id === viewer.id ? "You" : c.name, points: formatPoints(c.points), raw: c.points })),
    })),
    climbers: s.climbers.map((c) => ({
      id: c.id,
      name: c.id === viewer.id ? "You" : c.name,
      team: c.team_id ? teamName.get(c.team_id) ?? "" : "",
      rank: c.rank,
      points: formatPoints(c.points),
      routes: c.routesDone,
    })),
  };
  return (
    <main className="screen">
      <Board data={data} />
      <Nav current="board" />
    </main>
  );
}
