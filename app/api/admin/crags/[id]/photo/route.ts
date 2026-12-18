import { rpc } from "@/lib/rpc";
import { fail, ok, organiserContext, readJson } from "@/lib/server/http";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 3 * 1024 * 1024;

// The phone shrinks the photo first (which also drops its location data) and sends base64.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await organiserContext();
  if ("error" in c) return c.error;
  const { id } = await params;
  if (!c.state.crags.some((x) => x.id === id)) return fail(404, "Unknown crag");
  const b = (await readJson(req)) as { content_type?: unknown; data?: unknown } | null;
  const type = String(b?.content_type ?? "");
  const data = String(b?.data ?? "");
  if (!TYPES.includes(type)) return fail(400, "Use a JPEG, PNG or WebP photo");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return fail(400, "That photo didn't arrive whole. Try again.");
  const bytes = Buffer.from(data, "base64");
  if (bytes.length > MAX_BYTES) return fail(400, "That photo is too big");
  const magic = bytes.subarray(0, 12).toString("hex");
  const real = magic.startsWith("ffd8ff") ? "image/jpeg" : magic.startsWith("89504e47") ? "image/png" : magic.startsWith("52494646") && magic.endsWith("57454250") ? "image/webp" : null;
  if (real !== type) return fail(400, "That file isn't the photo type it says it is");
  const photoId = await rpc<string>("save_photo", { p_crag: id, p_content_type: type, p_base64: data, p_actor: c.viewer.id });
  return ok({ id: photoId, path: `/photos/${photoId}` });
}
