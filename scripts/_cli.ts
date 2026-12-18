// Shared bits for the command-line scripts.
import { rpc } from "../lib/rpc";
import type { EventState } from "../lib/standings";

export function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

export function flag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

export function need(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`Set ${name} first (see .env.example).`);
    process.exit(1);
  }
  return v;
}

export async function currentState(): Promise<EventState | null> {
  const s = await rpc<EventState | null>("event_state", {});
  return s?.event ? s : null;
}

export function die(msg: string): never {
  console.error(msg);
  process.exit(1);
}
