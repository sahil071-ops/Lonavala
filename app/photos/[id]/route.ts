import { rpc } from "@/lib/rpc";
import { getViewer } from "@/lib/server/auth";

const UUID = /^[0-9a-f-]{36}$/i;

// A replaced wall photo. Each upload has its own id, so it never changes and can be cached for good.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getViewer())) return new Response("Sign in", { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return new Response("Not found", { status: 404 });
  const p = await rpc<{ content_type: string; data: string } | null>("get_photo", { p_id: id });
  if (!p) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(p.data, "base64"), {
    headers: { "content-type": p.content_type, "cache-control": "private, max-age=31536000, immutable" },
  });
}
