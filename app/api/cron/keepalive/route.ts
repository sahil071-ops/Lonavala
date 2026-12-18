import { timingSafeEqual } from "node:crypto";
import { rpc } from "@/lib/rpc";
import { env } from "@/lib/env";
import { fail, ok } from "@/lib/server/http";

// Daily Vercel cron job: one small query so a free Supabase project doesn't pause.
export async function GET(req: Request) {
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${env.cronSecret}`);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return fail(401, "No");
  await rpc("ping");
  return ok({ ok: true, at: new Date().toISOString() });
}
