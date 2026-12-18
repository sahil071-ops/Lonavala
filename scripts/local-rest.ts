// Development only: a tiny stand-in for Supabase's REST endpoint that serves
// POST /rest/v1/rpc/<function>, the only kind of call this app makes.
// Usage: DATABASE_URL=postgres://... LOCAL_SECRET_KEY=dev-secret npx tsx scripts/local-rest.ts
import http from "node:http";
import pg from "pg";

if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV) {
  console.error("local-rest is for development only.");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://app:app@localhost:5432/climbs" });
const key = process.env.LOCAL_SECRET_KEY ?? "dev-secret";
const port = Number(process.env.PORT ?? 54321);

type Arg = { name: string; type: string };
const signatures = new Map<string, { args: Arg[]; returns: string }>();

async function signature(fn: string) {
  if (signatures.has(fn)) return signatures.get(fn)!;
  const { rows } = await pool.query(
    `select coalesce(p.proargnames, '{}') as names,
            array(select format_type(t, null) from unnest(p.proargtypes) as t) as types,
            format_type(p.prorettype, null) as returns
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = $1`,
    [fn],
  );
  if (!rows[0]) return null;
  const sig = {
    args: (rows[0].names as string[]).map((name, i) => ({ name, type: (rows[0].types as string[])[i] })),
    returns: rows[0].returns as string,
  };
  signatures.set(fn, sig);
  return sig;
}

function send(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

http
  .createServer(async (req, res) => {
    const m = req.url?.match(/^\/rest\/v1\/rpc\/([a-z_]+)/);
    if (req.method !== "POST" || !m) return send(res, 404, { message: "not found" });
    if (req.headers.apikey !== key) return send(res, 401, { message: "bad key" });
    let raw = "";
    for await (const chunk of req) raw += chunk;
    try {
      const body = raw ? JSON.parse(raw) : {};
      const sig = await signature(m[1]);
      if (!sig) return send(res, 404, { message: `function ${m[1]} not found`, code: "PGRST202" });
      const used = sig.args.filter((a) => a.name in body);
      const params = used.map((a) => (a.type === "jsonb" ? JSON.stringify(body[a.name]) : body[a.name]));
      const call = `select to_jsonb(public.${m[1]}(${used.map((a, i) => `${a.name} => $${i + 1}::${a.type}`).join(", ")})) as r`;
      const { rows } = await pool.query(call, params);
      send(res, 200, sig.returns === "void" ? null : (rows[0]?.r ?? null));
    } catch (e) {
      const err = e as { message: string; code?: string };
      send(res, 400, { message: err.message, code: err.code });
    }
  })
  .listen(port, () => console.log(`local-rest on http://localhost:${port}`));
