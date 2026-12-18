import { rpc } from "@/lib/rpc";
import { env } from "@/lib/env";
import { formatCode, generateCode, hashCode, joinLink, whatsappLink } from "@/lib/codes";
import { fail, ok, organiserContext } from "@/lib/server/http";

// Send code, Resend and New code all do this: a fresh code that cancels the old one
// and signs the person out everywhere. The code is shown this once.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await organiserContext();
  if ("error" in c) return c.error;
  const { id } = await params;
  const person = c.state.climbers.find((x) => x.id === id);
  if (!person) return fail(404, "Unknown climber");
  const code = generateCode();
  await rpc("issue_code", { p_climber: id, p_code_hash: hashCode(code, env.codePepper), p_actor: c.viewer.id });
  return ok({
    name: person.name,
    code: formatCode(code),
    link: joinLink(env.appUrl, code),
    whatsapp: whatsappLink(person.name, env.appUrl, code),
    self: id === c.viewer.id,
  });
}
