import NextAuth from "next-auth"
import { NextResponse } from "next/server"
import { authConfig } from "./auth.config"

const { auth } = NextAuth(authConfig)

// Once a handler function is passed to `auth()`, NextAuth no longer performs
// its default sign-in redirect, so the auth gating is replicated here. On top
// of that we forward the request path via `x-pathname` so server components
// (the dashboard layout) can enforce per-role page access — proxy/middleware
// itself must stay free of DB lookups.
export default auth((req) => {
  const { nextUrl } = req
  const isLoggedIn = !!req.auth?.user
  const isOnLogin = nextUrl.pathname.startsWith("/login")

  if (isOnLogin) {
    if (isLoggedIn) {
      return NextResponse.redirect(new URL("/dashboard", nextUrl))
    }
  } else if (!isLoggedIn) {
    const loginUrl = new URL("/login", nextUrl)
    loginUrl.searchParams.set("callbackUrl", nextUrl.href)
    return NextResponse.redirect(loginUrl)
  }

  const requestHeaders = new Headers(req.headers)
  requestHeaders.set("x-pathname", nextUrl.pathname)
  return NextResponse.next({ request: { headers: requestHeaders } })
})

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|icon.svg).*)"],
}
