import type { NextAuthConfig } from "next-auth"

// Edge-safe config (no Prisma, no argon2). Used by middleware.
// The full config with Credentials provider lives in auth.ts.
export const authConfig: NextAuthConfig = {
  pages: {
    signIn: "/login",
  },
  // Explicit 30-day session lifetime (rolling). A login stays valid this long
  // and is NOT expired earlier by any timer — only self sign-out or an admin
  // disabling the account (status -> INACTIVE) logs a user out before then.
  // Pinned here so behavior doesn't drift if the NextAuth default changes.
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user
      const isOnLogin = nextUrl.pathname.startsWith("/login")

      if (isOnLogin) {
        return isLoggedIn
          ? Response.redirect(new URL("/dashboard", nextUrl))
          : true
      }
      // every non-login route requires auth
      return isLoggedIn
    },
    jwt({ token, user }) {
      if (user) {
        token.userId = user.id
        token.username = (user as { username?: string }).username
        token.role = (user as { role?: string }).role
        token.status = (user as { status?: string }).status
      }
      return token
    },
    session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.userId as string
        session.user.username = token.username as string
        session.user.role = token.role as string
        session.user.status = token.status as string
      }
      return session
    },
  },
  providers: [], // filled in auth.ts
}
