"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { requireActiveUser } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"
import { roleHasPermission } from "@/lib/permissions"
import { fetchTransactionDetail } from "@/lib/transaction-detail"
import {
  adjustPlatformBalance,
  adjustPlatformRedeems,
  decreasePlayerRedeems,
  increasePlayerRedeems,
} from "@/lib/ledger-balances"
import {
  channels,
  events,
  publishRealtimeEvent,
} from "@/lib/pusher-server"
import { getRealtimeRedeem } from "@/lib/redeem-realtime"
import type { RedeemChangedPayload } from "@/lib/pusher-events"

type ActionResult<T = unknown> = ({ success: true } & T) | { error: string }

const createSchema = z.object({
  playerId: z.string().min(1, "Player is required"),
  facebookPageId: z.string().min(1, "Facebook page is required"),
  gameId: z.string().min(1, "Game is required"),
  amount: z.number().positive("Amount must be positive").max(99_999_999),
  notes: z.string().max(2000).nullable(),
})

const NOTE_MIN = 10
async function requireSession() {
  return requireActiveUser()
}

function revalidateRedeemViews() {
  revalidatePath("/transactions")
  revalidatePath("/redeems")
  revalidatePath("/redeems/pending")
  revalidatePath("/redeems/approved")
  revalidatePath("/redeems/completed")
  revalidatePath("/transactions/redeem")
}

async function publishRedeemChange(
  transactionId: string,
  status: "PENDING" | "APPROVED" | "PAID" | "DECLINED",
) {
  const payload: RedeemChangedPayload = {
    transactionId,
    status,
    redeem: await getRealtimeRedeem(transactionId),
    at: new Date().toISOString(),
  }
  await publishRealtimeEvent(channels.redeems, events.redeemChanged, payload).catch(
    () => {},
  )
}

async function ownsQueueLock(
  tx: Prisma.TransactionClient,
  transactionId: string,
  lockType: "pending" | "approved",
  userId: string,
) {
  const lock =
    lockType === "pending"
      ? await tx.pendingRedeemLock.findUnique({
          where: { transactionId },
          select: { userId: true },
        })
      : await tx.approvedRedeemLock.findUnique({
          where: { transactionId },
          select: { userId: true },
        })
  return lock?.userId === userId
}

function appendNote(
  prior: string | null,
  text: string,
): string {
  const stamp = new Date().toISOString().replace(/\.\d+Z$/, "Z")
  const line = `[${stamp}] ${text}`
  return prior ? `${prior}\n${line}` : line
}

function money(value: number): string {
  return `$${value.toFixed(2)}`
}

/**
 * Create a PENDING redeem. Player↔page consistency is enforced.
 */
export async function createRedeem(raw: {
  playerId: string
  facebookPageId: string
  gameId: string
  amount: number
  notes: string | null
}): Promise<ActionResult<{ transactionId: string }>> {
  const session = await requireSession()
  const data = createSchema.parse(raw)

  const player = await prisma.player.findUnique({
    where: { id: data.playerId },
    select: { id: true, name: true, facebookPageId: true },
  })
  if (!player) return { error: "Player not found." }
  if (player.facebookPageId && player.facebookPageId !== data.facebookPageId) {
    const otherPage = await prisma.facebookPage.findUnique({
      where: { id: player.facebookPageId },
      select: { name: true },
    })
    return {
      error: `Mismatch: "${player.name}" belongs to "${
        otherPage?.name ?? "another page"
      }", not the one selected.`,
    }
  }
  const creationNote = `Payout created for ${money(data.amount)} by "${session.user.username}".${
    data.notes?.trim() ? ` Initial note: ${data.notes.trim()}` : ""
  }`
  const transaction = await prisma.$transaction(async (tx) => {
    const redeem = await tx.transaction.create({
      data: {
        type: "REDEEM",
        status: "PENDING",
        amount: data.amount,
        finalAmount: data.amount,
        playerId: data.playerId,
        gameId: data.gameId,
        facebookPageId: data.facebookPageId,
        createdByUserId: session.user.id,
        notes: creationNote,
      },
    })
    await tx.transactionEvent.create({
      data: {
        transactionId: redeem.id,
        type: "REDEEM_CREATED",
        toStatus: "PENDING",
        newFinalAmount: data.amount,
        note: creationNote,
        actorUserId: session.user.id,
      },
    })
    return redeem
  })

  revalidateRedeemViews()
  await publishRedeemChange(transaction.id, "PENDING")
  return { success: true, transactionId: transaction.id }
}

/**
 * PENDING → APPROVED. Releases the pending lock.
 */
export async function approveRedeem(
  transactionId: string,
  raw: { note: string; finalAmount: number },
): Promise<ActionResult> {
  const session = await requireSession()
  if (!(await roleHasPermission(session.user.role, "redeem.approve"))) {
    return { error: "You do not have permission to approve payouts." }
  }
  const canAdjustAmount = await roleHasPermission(
    session.user.role,
    "redeem.adjust_amount",
  )
  const cleanNote = raw.note.trim()
  if (cleanNote.length < NOTE_MIN) {
    return { error: `Note must be at least ${NOTE_MIN} characters.` }
  }
  if (!Number.isFinite(raw.finalAmount) || raw.finalAmount <= 0) {
    return { error: "Final amount must be positive." }
  }

  const result: ActionResult = await prisma.$transaction(async (tx) => {
    const t = await tx.transaction.findUnique({
      where: { id: transactionId },
      select: {
        id: true,
        type: true,
        status: true,
        notes: true,
        finalAmount: true,
      },
    })
    if (!t || t.type !== "REDEEM") return { error: "Payout not found." }
    if (t.status !== "PENDING") {
      return { error: `Payout is in status ${t.status}, not PENDING.` }
    }
    if (!(await ownsQueueLock(tx, transactionId, "pending", session.user.id))) {
      return { error: "Lock this payout before approving it." }
    }
    const previousFinalAmount = Number(t.finalAmount)
    const amountChanged = previousFinalAmount !== raw.finalAmount
    if (amountChanged && !canAdjustAmount) {
      return { error: "You do not have permission to adjust payout amounts." }
    }

    const approvalNote = amountChanged
      ? `Payout approved and amount adjusted from ${money(
          previousFinalAmount,
        )} to ${money(raw.finalAmount)} by "${session.user.username}". Note: ${cleanNote}`
      : `Payout approved by "${session.user.username}". Note: ${cleanNote}`
    const nextNotes = appendNote(t.notes, approvalNote)

    await tx.transaction.update({
      where: { id: transactionId },
      data: {
        status: "APPROVED",
        finalAmount: raw.finalAmount,
        approvedAt: new Date(),
        processedByUserId: session.user.id,
        notes: nextNotes,
      },
    })
    await tx.transactionEvent.create({
      data: {
        transactionId,
        type: "REDEEM_APPROVED",
        fromStatus: "PENDING",
        toStatus: "APPROVED",
        previousFinalAmount: t.finalAmount,
        newFinalAmount: raw.finalAmount,
        note: approvalNote,
        actorUserId: session.user.id,
      },
    })
    await tx.pendingRedeemLock.deleteMany({ where: { transactionId } })
    return { success: true }
  })

  if ("error" in result) return result
  revalidateRedeemViews()
  await publishRedeemChange(transactionId, "APPROVED")
  return { success: true }
}

/**
 * APPROVED → PAID. Stamps the chosen payment platform and moves the redeem
 * into the paid ledger used by audits and player totals.
 */
export async function payRedeem(
  transactionId: string,
  raw: { paymentPlatformId: string },
): Promise<ActionResult> {
  const session = await requireSession()
  if (!(await roleHasPermission(session.user.role, "redeem.pay"))) {
    return { error: "You do not have permission to mark payouts paid." }
  }
  if (!raw.paymentPlatformId) return { error: "Payment platform is required." }

  const result: ActionResult = await prisma.$transaction(async (tx) => {
    const t = await tx.transaction.findUnique({
      where: { id: transactionId },
      select: {
        id: true,
        type: true,
        status: true,
        finalAmount: true,
        playerId: true,
        notes: true,
        createdAt: true,
      },
    })
    if (!t || t.type !== "REDEEM") return { error: "Payout not found." }
    if (t.status !== "APPROVED") {
      return { error: `Payout is in status ${t.status}, not APPROVED.` }
    }
    if (!(await ownsQueueLock(tx, transactionId, "approved", session.user.id))) {
      return { error: "Lock this payout before marking it paid." }
    }
    const platform = await tx.paymentPlatform.findUnique({
      where: { id: raw.paymentPlatformId },
      select: { name: true },
    })
    if (!platform) return { error: "Payment platform not found." }

    const paidNote = `Payout paid with payment platform "${platform.name}" by "${session.user.username}".`
    await tx.transaction.update({
      where: { id: transactionId },
      data: {
        status: "PAID",
        redeemCompletedAt: new Date(),
        paymentPlatformId: raw.paymentPlatformId,
        processedByUserId: session.user.id,
        notes: appendNote(t.notes, paidNote),
      },
    })
    await tx.approvedRedeemLock.deleteMany({ where: { transactionId } })
    await tx.transactionEvent.create({
      data: {
        transactionId,
        type: "REDEEM_PAID",
        fromStatus: "APPROVED",
        toStatus: "PAID",
        previousFinalAmount: t.finalAmount,
        newFinalAmount: t.finalAmount,
        note: paidNote,
        actorUserId: session.user.id,
        metadata: {
          paymentPlatformId: raw.paymentPlatformId,
          paymentPlatformName: platform.name,
        },
      },
    })
    await increasePlayerRedeems(tx, t.playerId, t.finalAmount, t.createdAt)
    await adjustPlatformBalance(tx, raw.paymentPlatformId, t.finalAmount.negated())
    await adjustPlatformRedeems(tx, raw.paymentPlatformId, t.finalAmount, 1)
    return { success: true }
  })

  if ("error" in result) return result
  revalidateRedeemViews()
  revalidatePath("/dashboard")
  await publishRedeemChange(transactionId, "PAID")
  return { success: true }
}

/**
 * PENDING or APPROVED → DECLINED. Releases whichever lock matches the source
 * status. Cashout / manager / admin only (agents create requests, they don't
 * decide them).
 */
export async function declineRedeem(
  transactionId: string,
  reason: string,
): Promise<ActionResult> {
  const session = await requireSession()
  if (!(await roleHasPermission(session.user.role, "redeem.decline"))) {
    return { error: "You do not have permission to decline payouts." }
  }
  if (reason.trim().length < NOTE_MIN) {
    return { error: `Reason must be at least ${NOTE_MIN} characters.` }
  }

  const result: ActionResult = await prisma.$transaction(async (tx) => {
    const t = await tx.transaction.findUnique({
      where: { id: transactionId },
      select: {
        id: true,
        type: true,
        status: true,
        notes: true,
        finalAmount: true,
      },
    })
    if (!t || t.type !== "REDEEM") return { error: "Payout not found." }
    if (t.status !== "PENDING" && t.status !== "APPROVED") {
      return { error: `Cannot decline a payout in status ${t.status}.` }
    }
    const lockType = t.status === "PENDING" ? "pending" : "approved"
    if (!(await ownsQueueLock(tx, transactionId, lockType, session.user.id))) {
      return { error: "Lock this payout before declining it." }
    }

    const declinedNote = `Payout declined by "${session.user.username}". Reason: ${reason.trim()}`
    await tx.transaction.update({
      where: { id: transactionId },
      data: {
        status: "DECLINED",
        declinedAt: new Date(),
        processedByUserId: session.user.id,
        notes: appendNote(t.notes, declinedNote),
      },
    })
    if (t.status === "PENDING") {
      await tx.pendingRedeemLock.deleteMany({ where: { transactionId } })
    } else {
      await tx.approvedRedeemLock.deleteMany({ where: { transactionId } })
    }
    await tx.transactionEvent.create({
      data: {
        transactionId,
        type: "REDEEM_DECLINED",
        fromStatus: t.status,
        toStatus: "DECLINED",
        previousFinalAmount: t.finalAmount,
        newFinalAmount: t.finalAmount,
        note: declinedNote,
        actorUserId: session.user.id,
      },
    })
    return { success: true }
  })

  if ("error" in result) return result
  revalidateRedeemViews()
  await publishRedeemChange(transactionId, "DECLINED")
  return { success: true }
}

export async function reverseRedeem(
  transactionId: string,
  raw: { targetStatus: "PENDING" | "APPROVED"; reason: string },
): Promise<ActionResult> {
  const session = await requireSession()
  if (!(await roleHasPermission(session.user.role, "redeem.reverse"))) {
    return { error: "You do not have permission to reverse payouts." }
  }
  const reason = raw.reason.trim()
  if (reason.length < NOTE_MIN) {
    return { error: `Reason must be at least ${NOTE_MIN} characters.` }
  }

  const result: ActionResult = await prisma.$transaction(async (tx) => {
    const t = await tx.transaction.findUnique({
      where: { id: transactionId },
      select: {
        id: true,
        type: true,
        status: true,
        amount: true,
        finalAmount: true,
        playerId: true,
        notes: true,
        paymentPlatformId: true,
        paymentPlatform: { select: { name: true } },
        processedBy: { select: { username: true } },
      },
    })
    if (!t || t.type !== "REDEEM") return { error: "Payout not found." }
    if (t.status !== "PAID" && t.status !== "APPROVED") {
      return { error: "Only paid or approved payouts can be reversed." }
    }
    if (t.status === "APPROVED" && raw.targetStatus !== "PENDING") {
      return { error: "Approved payouts can only be reversed to pending." }
    }
    if (
      t.status === "APPROVED" &&
      !(await ownsQueueLock(tx, transactionId, "approved", session.user.id))
    ) {
      return { error: "Lock this payout before reversing it." }
    }

    const note = `Payout reversed to "${raw.targetStatus.toLowerCase()}" by "${session.user.username}". Reason: ${reason}`

    // Optimistic guard: only transition if the row is still in the status we
    // read. A concurrent reversal (PAID has no queue lock) would otherwise let
    // the second writer overwrite the status AND re-run the ledger reversal.
    const transition = await tx.transaction.updateMany({
      where: { id: transactionId, status: t.status },
      data: {
        status: raw.targetStatus,
        approvedAt: raw.targetStatus === "APPROVED" ? undefined : null,
        redeemCompletedAt: null,
        paymentPlatformId: null,
        declinedAt: null,
        processedByUserId: session.user.id,
        notes: appendNote(t.notes, note),
      },
    })
    if (transition.count === 0) {
      return { error: "This payout was just changed by someone else. Refresh and try again." }
    }
    await tx.approvedRedeemLock.deleteMany({ where: { transactionId } })
    await tx.pendingRedeemLock.deleteMany({ where: { transactionId } })
    await tx.transactionEvent.create({
      data: {
        transactionId,
        type:
          raw.targetStatus === "PENDING"
            ? "REDEEM_REVERSED_TO_PENDING"
            : "REDEEM_REVERSED_TO_APPROVED",
        fromStatus: t.status,
        toStatus: raw.targetStatus,
        previousFinalAmount: t.finalAmount,
        newFinalAmount: t.finalAmount,
        note,
        actorUserId: session.user.id,
        metadata:
          t.status === "PAID"
            ? {
                clearedPaymentPlatformId: t.paymentPlatformId,
                clearedPaymentPlatformName: t.paymentPlatform?.name ?? null,
              }
            : undefined,
      },
    })
    if (t.status === "PAID") {
      await decreasePlayerRedeems(tx, t.playerId, t.finalAmount)
      if (t.paymentPlatformId) {
        await adjustPlatformBalance(tx, t.paymentPlatformId, t.finalAmount)
        await adjustPlatformRedeems(tx, t.paymentPlatformId, t.finalAmount.negated(), -1)
      }
    }
    return { success: true }
  })

  if ("error" in result) return result
  revalidateRedeemViews()
  revalidatePath("/dashboard")
  await publishRedeemChange(transactionId, raw.targetStatus)
  return { success: true }
}

/**
 * Fetch a redeem's full detail for the modal.
 */
export async function getRedeemDetail(transactionId: string) {
  await requireSession()
  const detail = await fetchTransactionDetail(transactionId)
  return detail?.type === "REDEEM" ? detail : null
}
