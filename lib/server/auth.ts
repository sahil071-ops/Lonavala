import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { rpc } from "../rpc";
import { env } from "../env";
import { hashCode, normaliseCode } from "../codes";

export const SESSION_COOKIE = "sid";
const SESSION_DAYS = 60;
const MAX_ATTEMPTS = 10;

export type Viewer = { id: string; name: string; role: "climber" | "organiser"; team_id: string | null; event_id: string };

function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** The signed-in climber for this request, or null. Checked against the database every request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  return rpc<Viewer | null>("session_climber", { p_token_hash: tokenHash(token) });
});

/** For pages: the signed-in climber, or a redirect to sign in. */
export async function requireViewer(): Promise<Viewer> {
  const v = await getViewer();
  if (!v) redirect("/signin");
  return v;
}

async function ipHash(): Promise<string> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  return createHmac("sha256", env.codePepper).update("ip:" + ip).digest("hex");
}

export type CodeCheck =
  | { ok: true; climber: Viewer }
  | { ok: false; status: number; error: string };

/** Look up a code, counting the attempt against this IP address. */
export async function checkCode(input: unknown): Promise<CodeCheck> {
  const attempts = await rpc<number>("record_sign_in_attempt", { p_ip_hash: await ipHash() });
  if (attempts > MAX_ATTEMPTS) {
    return { ok: false, status: 429, error: "Too many tries. Wait 10 minutes, then try again." };
  }
  const code = typeof input === "string" ? normaliseCode(input) : null;
  if (!code) return { ok: false, status: 400, error: "Codes are 8 letters and numbers, like K7MQ-4XPT." };
  const climber = await rpc<Viewer | null>("find_climber_by_code", { p_code_hash: hashCode(code, env.codePepper) });
  if (!climber) return { ok: false, status: 401, error: "That code didn't work. Check it against your WhatsApp message." };
  return { ok: true, climber };
}

export async function startSession(climberId: string) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 3600 * 1000);
  await rpc("create_session", { p_climber: climberId, p_token_hash: tokenHash(token), p_expires_at: expires.toISOString() });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await rpc("delete_session", { p_token_hash: tokenHash(token) });
  jar.delete(SESSION_COOKIE);
}
