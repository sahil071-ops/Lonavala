import { checkCode, startSession } from "@/lib/server/auth";
import { fail, ok, readJson } from "@/lib/server/http";

export async function POST(req: Request) {
  const body = (await readJson(req)) as { code?: unknown } | null;
  const r = await checkCode(body?.code);
  if (!r.ok) return fail(r.status, r.error);
  await startSession(r.climber.id);
  return ok({ name: r.climber.name });
}
