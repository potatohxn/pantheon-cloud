import { DefaultSession } from "next-auth"

declare module "next-auth" {
  interface User {
    username?: string
    role?: string
    status?: string
  }

  interface Session {
    user: {
      id: string
      username: string
      role: string
      status: string
    } & DefaultSession["user"]
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId?: string
    username?: string
    role?: string
    status?: string
  }
}
