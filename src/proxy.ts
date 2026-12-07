import { NextResponse, type NextRequest } from "next/server";

// Fast check only: no session cookie → straight to the login page.
// Real permission checks happen in every page, action and API route.
export function proxy(request: NextRequest) {
  if (!request.cookies.has("cap_session")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/coach/:path*", "/app/:path*"] };
