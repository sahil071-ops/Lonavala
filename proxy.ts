import { NextResponse, type NextRequest } from "next/server";

// A quick gate: pages need a session cookie. The real check (is the session valid?)
// happens on the server for every page and API request.
const PUBLIC = ["/signin", "/join", "/api/auth/", "/api/cron/", "/robots.txt"];

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(p))) return NextResponse.next();
  if (req.cookies.has("sid")) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Sign in again" }, { status: 401 });
  return NextResponse.redirect(new URL("/signin", req.url));
}

export const config = {
  matcher: ["/((?!_next/|walls/|favicon|icon|apple-icon|manifest).*)"],
};
