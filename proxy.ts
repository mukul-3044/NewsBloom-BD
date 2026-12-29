import { NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);

  const language = request.nextUrl.pathname.startsWith("/en/")
    ? "en"
    : "bn";

  requestHeaders.set("x-newsbloom-language", language);

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export const config = {
  matcher: [
    "/((?!api/|_next/|favicon.ico|.*\\\\..*).*)",
  ],
};
