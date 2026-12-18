// Make the first organiser and print their one sign-in code. There is no public sign-up.
// Usage: npm run organiser:create -- --name "Sahil" [--team "Team name"]
import { rpc } from "../lib/rpc";
import { formatCode, generateCode, hashCode, joinLink } from "../lib/codes";
import { arg, currentState, die, flag, need } from "./_cli";

need("SUPABASE_URL");
need("SUPABASE_SECRET_KEY");
const pepper = need("CODE_PEPPER");
const appUrl = need("APP_URL");

const name = arg("name")?.trim();
if (!name) die('Give a name: npm run organiser:create -- --name "Sahil"');

const state = await currentState();
if (!state) die("No event yet. Run npm run db:seed first.");
if (state.climbers.some((c) => c.role === "organiser") && !flag("another")) {
  die("There's already an organiser. Pass --another to add one more.");
}

let teamId: string | null = null;
const teamName = arg("team")?.trim();
if (teamName) {
  teamId = state.teams.find((t) => t.name === teamName)?.id ?? (await rpc<string>("create_team", { p_event: state.event.id, p_name: teamName }));
}

const code = generateCode();
await rpc("create_climber", { p_event: state.event.id, p_team: teamId, p_name: name, p_role: "organiser", p_code_hash: hashCode(code, pepper) });

console.log(`\n${name} is an organiser${teamName ? ` on ${teamName}` : ""}.`);
console.log(`Code: ${formatCode(code)}   (shown once, only the hash is stored)`);
console.log(`Link: ${joinLink(appUrl, code)}\n`);
