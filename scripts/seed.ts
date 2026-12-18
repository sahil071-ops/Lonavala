// Load the event, crags, routes and scoring table from seed/. Seeds no people.
// Usage: npm run db:seed [-- --name "Lonavala climbing weekend"] [-- --again]
import { readFileSync } from "node:fs";
import { rpc } from "../lib/rpc";
import { arg, currentState, die, flag, need } from "./_cli";

need("SUPABASE_URL");
need("SUPABASE_SECRET_KEY");

const routes = JSON.parse(readFileSync(new URL("../seed/routes.json", import.meta.url), "utf8"));
const scoring = JSON.parse(readFileSync(new URL("../seed/scoring.json", import.meta.url), "utf8"));

const existing = await currentState();
if (existing && !flag("again")) {
  die(`There's already an event (“${existing.event.name}”). Pass --again to make a second one; the app uses the newest.`);
}

const id = await rpc<string>("seed_event", {
  p: { name: arg("name") ?? "Climbing weekend", scoring, crags: routes.crags },
});
const state = await currentState();
const n = state!.crags.reduce((a, c) => a + c.routes.length, 0);
console.log(`Made event ${id}: ${state!.crags.length} crags, ${n} routes.`);
console.log("Next: npm run organiser:create -- --name \"Your name\"");
