import "server-only"

import { cache } from "react"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/session"

/**
 * Thrown by requireActiveUser() when the caller has a valid session (JWT) but
 * their account is no longer ACTIVE (e.g. an admin disabled them). Distinct from
 * a plain "Unauthorized" (no session at all) so callers can react differently.
 */
export class InactiveUserError extends Error {
  constructor() {
    super("Account disabled")
    this.name = "InactiveUserError"
  }
}

/**
 * Authoritative "is this user still allowed in?" check, read fresh from the DB.
 *
 * This replaces the old 30s client poll against /api/session-status: instead of
 * a wall-clock timer hammering Vercel + Neon for every open tab, status is read
 * only on the request paths that already run (a layout render on navigation, or
 * a mutating server action). It is a single indexed primary-key lookup, wrapped
 * in React `cache()` so it runs at most ONCE per request no matter how many
 * server components / actions ask for it in the same render. getSession() is
 * itself cache(auth), so the JWT is decoded once too.
 */
const readStatusActive = cache(async (userId: string): Promise<boolean> => {
  const row = await prisma.user.findUnique({
    where: { id: userId },
    select: { status: true },
  })
  return row?.status === "ACTIVE"
})

/**
 * Read-path enforcement helper. Returns the session userId and whether the
 * account is still ACTIVE. Use in server components (e.g. the dashboard layout)
 * to gate rendering without throwing. Returns userId=null when there is no
 * session at all.
 */
export const getSessionActivity = cache(
  async (): Promise<{ userId: string | null; active: boolean }> => {
    const session = await getSession()
    const userId = session?.user?.id ?? null
    if (!userId) return { userId: null, active: false }
    return { userId, active: await readStatusActive(userId) }
  },
)

/**
 * Like requireActiveUser() but non-throwing — returns the session together with
 * whether the account is still ACTIVE. Use in guards that return a result object
 * (e.g. { ok: false, error } role guards) rather than throwing.
 */
export const getActiveSession = cache(async () => {
  const session = await getSession()
  const userId = session?.user?.id ?? null
  const active = userId ? await readStatusActive(userId) : false
  return { session, active }
})

/**
 * Write-path enforcement helper. Throws InactiveUserError if the account is
 * disabled, plain Error("Unauthorized") if there is no session. Use this in
 * every mutating server action so a disabled user holding a still-valid JWT
 * cannot perform actions, regardless of whether their browser ever caught the
 * realtime logout signal.
 */
export const requireActiveUser = cache(async () => {
  const session = await getSession()
  if (!session?.user?.id) throw new Error("Unauthorized")
  if (!(await readStatusActive(session.user.id))) throw new InactiveUserError()
  return session
})
