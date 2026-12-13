import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import { verify } from "@node-rs/argon2"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { authConfig } from "./auth.config"

const credentialsSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
  pincode: z.string().regex(/^\d{4}$/),
})

export const { handlers, signIn, signOut, auth } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        username: {},
        password: {},
        pincode: {},
      },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw)
        if (!parsed.success) return null

        const { username, password, pincode } = parsed.data

        const user = await prisma.user.findUnique({
          where: { username },
        })
        if (!user || user.status !== "ACTIVE") return null

        const passwordOk = await verify(user.passwordHash, password)
        if (!passwordOk) return null

        // Pincode is set on first login. If null, caller will be sent
        // to a "set PIN" screen via a separate flow (TODO Phase 3).
        if (!user.pincodeHash) return null

        const pincodeOk = await verify(user.pincodeHash, pincode)
        if (!pincodeOk) return null

        return {
          id: user.id,
          username: user.username,
          role: user.role,
          status: user.status,
        }
      },
    }),
  ],
})
