// Development only: three obviously fake teams with four climbers each, and their codes.
// Refuses to run against anything but a local database.
// Usage: npm run dev:fake-teams
import { rpc } from "../lib/rpc";
import { formatCode, generateCode, hashCode, joinLink } from "../lib/codes";
import { currentState, die, need } from "./_cli";

const url = need("SUPABASE_URL");
const pepper = need("CODE_PEPPER");
const appUrl = need("APP_URL");

const host = new URL(url).hostname;
if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV || !["localhost", "127.0.0.1", "::1"].includes(host)) {
  die(`Refusing: fake teams are for a local database only, and SUPABASE_URL points at ${host}.`);
}

const state = await currentState();
if (!state) die("No event yet. Run npm run db:seed first.");

const teams = {
  "Fake Slab Happy": ["Fake Asha", "Fake Kabir", "Fake Meera", "Fake Rohan"],
  "Fake Jug Life": ["Fake Dev", "Fake Isha", "Fake Nikhil", "Fake Zoya"],
  "Fake Crimp Squad": ["Fake Farah", "Fake Jai", "Fake Lata", "Fake Omkar"],
};

for (const [team, people] of Object.entries(teams)) {
  if (state.teams.some((t) => t.name === team)) die(`${team} already exists.`);
  const teamId = await rpc<string>("create_team", { p_event: state.event.id, p_name: team });
  console.log(`\n${team}`);
  for (const name of people) {
    const code = generateCode();
    await rpc("create_climber", { p_event: state.event.id, p_team: teamId, p_name: name, p_role: "climber", p_code_hash: hashCode(code, pepper) });
    console.log(`  ${name.padEnd(12)} ${formatCode(code)}  ${joinLink(appUrl, code)}`);
  }
}
