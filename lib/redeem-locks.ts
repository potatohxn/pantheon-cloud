"use server"

import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { requireActiveUser } from "@/lib/auth-guard"
import { roleHasPermission } from "@/lib/permissions"
import {
  channels,
  events,
  publishRealtimeEvent,
} from "@/lib/pusher-server"
import type { LockChangedPayload } from "@/lib/pusher-events"

export type LockType = "pending" | "approved"
const LOCK_DURATION_MS = 30 * 60 * 1000 // 30 minutes

type ActionResult = { success: true } | { error: string }

async function requireSession() {
  return requireActiveUser()
}

function table(lockType: LockType) {
  return lockType === "pending" ? prisma.pendingRedeemLock : prisma.approvedRedeemLock
}

function lockEvent(lockType: LockType) {
  return lockType === "pending"
    ? events.pendingLockChanged
    : events.approvedLockChanged
}

async function publishLockChange(lockType: LockType, transactionId: string) {
  try {
    const t = table(lockType)
    // @ts-expect-error - same pending/approved union issue as other lock helpers
    const lock = await t.findUnique({
      where: { transactionId },
      include: { user: { select: { username: true } } },
    })
    const payload: LockChangedPayload = {
      lockType,
      transactionId,
      lock: lock
        ? {
            userId: lock.userId,
            holder: lock.user.username,
            createdAt: lock.createdAt.toISOString(),
          }
        : null,
      at: new Date().toISOString(),
    }
    await publishRealtimeEvent(channels.locks, lockEvent(lockType), payload)
  } catch {
    // Realtime should not make the lock mutation itself fail.
  }
}

/**
 * Try to acquire a lock. Race-safe via the composite-PK uniqueness of
 * transactionId. If a different user already holds it, returns an error with
 * the current holder's username so the UI can show "Locked by X". If THIS
 * user already holds it (e.g. re-opening the modal), the call is idempotent.
 */
export async function acquireLock(
  transactionId: string,
  lockType: LockType,
): Promise<
  | { success: true }
  | { error: string; lockedBy?: { userId: string; username: string } }
> {
  const session = await requireSession()
  const userId = session.user.id
  const t = table(lockType)
  const expectedStatus = lockType === "pending" ? "PENDING" : "APPROVED"
  const transaction = await prisma.transaction.findUnique({
    where: { id: transactionId },
    select: { type: true, status: true },
  })
  if (!transaction || transaction.type !== "REDEEM") {
    return { error: "Redeem not found." }
  }
  if (transaction.status !== expectedStatus) {
    return { error: `Only ${expectedStatus.toLowerCase()} redeems can be locked here.` }
  }

  try {
    // @ts-expect-error — Prisma's create signature differs between Pending and Approved
    // (both have the same shape, so the runtime call is identical), but TS treats
    // them as separate models and the union loses type info. Safe to call.
    await t.create({ data: { transactionId, userId } })
    await publishLockChange(lockType, transactionId)
    return { success: true }
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      // @ts-expect-error — same reason as above
      const existing = await t.findUnique({
        where: { transactionId },
        include: { user: { select: { id: true, username: true } } },
      })
      if (
        existing &&
        Date.now() - existing.createdAt.getTime() >= LOCK_DURATION_MS
      ) {
        // @ts-expect-error - same pending/approved union issue as other lock helpers
        await t.deleteMany({ where: { transactionId } })
        await publishLockChange(lockType, transactionId)
        return acquireLock(transactionId, lockType)
      }
      if (existing?.userId === userId) return { success: true }
      return {
        error: existing
          ? `Locked by ${existing.user.username}.`
          : "Lock acquire failed (race).",
        lockedBy: existing
          ? { userId: existing.user.id, username: existing.user.username }
          : undefined,
      }
    }
    throw err
  }
}

/**
 * Release a lock you own. Silently no-ops if you don't hold it.
 */
export async function releaseLock(
  transactionId: string,
  lockType: LockType,
): Promise<ActionResult> {
  const session = await requireSession()
  const t = table(lockType)
  // @ts-expect-error — same union issue as in acquireLock
  await t.deleteMany({
    where: { transactionId, userId: session.user.id },
  })
  await publishLockChange(lockType, transactionId)
  return { success: true }
}

/**
 * Manager/admin override. Releases ANY lock on this transaction.
 */
export async function breakLock(
  transactionId: string,
  lockType: LockType,
): Promise<ActionResult> {
  const session = await requireSession()
  if (!(await roleHasPermission(session.user.role, "redeem.force_unlock"))) {
    return { error: "You do not have permission to force unlock redeems." }
  }
  const t = table(lockType)
  // @ts-expect-error — same union issue
  await t.deleteMany({ where: { transactionId } })
  await publishLockChange(lockType, transactionId)
  return { success: true }
}

/**
 * Server-side stale-lock reaper. Locks live for 30 minutes from creation time,
 * regardless of whether a tab stays open. Called by the cleanup cron and queue
 * pages before they load.
 */
export async function reapStaleLocks(): Promise<{
  pendingDeleted: number
  approvedDeleted: number
}> {
  const cutoff = new Date(Date.now() - LOCK_DURATION_MS)
  const [stalePending, staleApproved] = await Promise.all([
    prisma.pendingRedeemLock.findMany({
      where: { createdAt: { lt: cutoff } },
      select: { transactionId: true },
    }),
    prisma.approvedRedeemLock.findMany({
      where: { createdAt: { lt: cutoff } },
      select: { transactionId: true },
    }),
  ])
  const [pending, approved] = await Promise.all([
    prisma.pendingRedeemLock.deleteMany({ where: { createdAt: { lt: cutoff } } }),
    prisma.approvedRedeemLock.deleteMany({ where: { createdAt: { lt: cutoff } } }),
  ])
  await Promise.all([
    ...stalePending.map(({ transactionId }) =>
      publishLockChange("pending", transactionId),
    ),
    ...staleApproved.map(({ transactionId }) =>
      publishLockChange("approved", transactionId),
    ),
  ])
  return { pendingDeleted: pending.count, approvedDeleted: approved.count }
}
