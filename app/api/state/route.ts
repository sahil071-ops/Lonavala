import { context, ok } from "@/lib/server/http";

// Everything the phone needs, for refreshes and the offline cache.
export async function GET() {
  const c = await context();
  if ("error" in c) return c.error;
  return ok({ viewer: c.viewer, state: c.state });
}
