import { toIstInput } from "@/lib/views";
import { climbsCsv, exportJson } from "@/lib/admin";
import { organiserContext } from "@/lib/server/http";

// ?format=csv for climbs as a spreadsheet, otherwise everything as JSON.
export async function GET(req: Request) {
  const c = await organiserContext();
  if ("error" in c) return c.error;
  const csv = new URL(req.url).searchParams.get("format") === "csv";
  // India time, like everything else the organiser sees.
  const stamp = toIstInput(new Date().toISOString()).replace(/[:T]/g, "-");
  const body = csv ? "\ufeff" + climbsCsv(c.state) : JSON.stringify(exportJson(c.state), null, 2);
  return new Response(body, {
    headers: {
      "content-type": csv ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="climbs-${stamp}.${csv ? "csv" : "json"}"`,
      "cache-control": "no-store",
    },
  });
}
