import { checkCode } from "@/lib/server/auth";
import { fail, ok, readJson } from "@/lib/server/http";

// Used by /join to show "Sign in as Asha" before signing in.
export async function POST(req: Request) {
  const body = (await readJson(req)) as { code?: unknown } | null;
  const r = await checkCode(body?.code);
  if (!r.ok) return fail(r.status, r.error);
  return ok({ name: r.climber.name });
}
