import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Sends visitors without a session cookie to the sign-in page. This is only a fast redirect: the API
 * checks the session itself on every request, so a forged cookie gets nothing but 401s.
 */
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();
  const url = new URL("/signin", request.url);
  if (request.nextUrl.pathname !== "/") url.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  // Every page except sign-in, the API (which answers 401 itself) and static files.
  matcher: ["/((?!signin|api|_next/static|_next/image|favicon.ico|.*\\.[a-z0-9]+$).*)"],
};
