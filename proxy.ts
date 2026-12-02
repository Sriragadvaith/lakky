import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "node:crypto";

export function proxy(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i.test(host)) {
    return new NextResponse("This inventory workspace is available only on localhost.", { status: 403 });
  }

  const pathname = request.nextUrl.pathname;
  if (pathname.startsWith("/api/")) {
    if (pathname === "/api/inventory" || pathname === "/api/weather") return NextResponse.next();
    return new NextResponse("This endpoint has been retired.", { status: 410 });
  }

  const development = process.env.NODE_ENV === "development";
  const nonce = randomBytes(16).toString("base64");
  const policy = [
    "default-src 'self'",
    development ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'" : `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    development ? "connect-src 'self' ws: wss:" : "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
  ].join("; ");
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/((?!_next/|art/|favicon.ico|icon.png|robots.txt|sitemap.xml).*)"] };
