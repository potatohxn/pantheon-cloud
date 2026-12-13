"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { requireActiveUser } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"
import { roleHasPermission } from "@/lib/permissions"
import {
  adjustPlatformBalance,
  adjustPlatformDeposits,
  decreasePlayerDeposits,
  increasePlayerDeposits,
} from "@/lib/ledger-balances"
import {
  channels,
  events,
  publishRealtimeEvent,
} from "@/lib/pusher-server"
import type { TransactionChangedPayload } from "@/lib/pusher-events"

type ActionResult<T = unknown> = ({ success: true } & T) | { error: string }

// Broadcast a transaction status change to anyone viewing the transactions
// list so their card updates without a manual refresh. Best-effort: a Pusher
// failure must never fail the underlying mutation.
async function publishTransactionChange(transactionId: string, status: string) {
  const payload: TransactionChangedPayload = {
    transactionId,
    status,
    at: new Date().toISOString(),
  }
  await publishRealtimeEvent(
    channels.transactions,
    events.transactionChanged,
    payload,
  ).catch(() => {})
}

const createSchema = z.object({
  playerId: z.string().min(1, "Player is required"),
  facebookPageId: z.string().min(1, "Facebook page is required"),
  paymentPlatformId: z.string().nullable(),
  gameId: z.string().min(1, "Game is required"),
  amount: z.number().positive("Amount must be positive").max(99_999_999),
  notes: z.string().max(2000).nullable(),
  isRedeposit: z.boolean().default(false),
}).superRefine((data, ctx) => {
  if (!data.isRedeposit && !data.paymentPlatformId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["paymentPlatformId"],
      message: "Payment platform is required",
    })
  }
})

async function requireSession() {
  return requireActiveUser()
}

function revalidateDepositViews() {
  revalidatePath("/transactions")
  revalidatePath("/deposits")
  revalidatePath("/transactions/deposit")
}

function appendNote(prior: string | null, line: string): string {
  return prior ? `${prior}\n${line}` : line
}

/**
 * Create a deposit. One-step: status=COMPLETED.
 *
 * Player↔page consistency is enforced — if the chosen player belongs to a
 * different FB page than the one selected in the form, the create is rejected.
 * This catches a real-world bug where agents pick the wrong page first and
 * then a player from a different page.
 */
export async function createDeposit(raw: {
  playerId: string
  facebookPageId: string
  paymentPlatformId: string | null
  gameId: string
  amount: number
  notes: string | null
  isRedeposit: boolean
}): Promise<ActionResult<{ transactionId: string }>> {
  const session = await requireSession()
  const data = createSchema.parse(raw)

  // Consistency: player must be on the selected FB page (or have no page).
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
      }", not the one selected. Re-select the correct page.`,
    }
  }

  const result = await prisma.$transaction(async (tx) => {
    const depositLabel = data.isRedeposit ? "ReDeposit" : "Payment"
    const creationNote = `${depositLabel} created for ${data.amount.toFixed(2)} by "${session.user.username}".${
      data.notes?.trim() ? ` Initial note: ${data.notes.trim()}` : ""
    }`
    const transaction = await tx.transaction.create({
      data: {
        type: "DEPOSIT",
        status: "COMPLETED",
        amount: data.amount,
        finalAmount: data.amount,
        playerId: data.playerId,
        paymentPlatformId: data.isRedeposit ? null : data.paymentPlatformId,
        gameId: data.gameId,
        facebookPageId: data.facebookPageId,
        createdByUserId: session.user.id,
        processedByUserId: session.user.id,
        isRedeposit: data.isRedeposit,
        notes: creationNote,
      },
    })
    await tx.transactionEvent.create({
      data: {
        transactionId: transaction.id,
        type: "DEPOSIT_CREATED",
        toStatus: "COMPLETED",
        newFinalAmount: data.amount,
        note: creationNote,
        actorUserId: session.user.id,
      },
    })
    await increasePlayerDeposits(tx, data.playerId, data.amount, transaction.createdAt)
    if (!data.isRedeposit && data.paymentPlatformId) {
      await adjustPlatformBalance(tx, data.paymentPlatformId, data.amount)
      await adjustPlatformDeposits(tx, data.paymentPlatformId, data.amount, 1)
    }
    if (data.notes && data.notes.trim()) {
      await tx.playerNote.create({
        data: {
          playerId: data.playerId,
          body: `[${depositLabel} ${transaction.id}] ${data.notes.trim()}`,
          createdByUserId: session.user.id,
        },
      })
    }
    return transaction
  })

  revalidateDepositViews()
  revalidatePath("/dashboard")
  await publishTransactionChange(result.id, "COMPLETED")
  return { success: true, transactionId: result.id }
}

/**
 * Reverse a completed deposit. A cancelled deposit no longer contributes to
 * player totals or audits because only COMPLETED deposits are counted.
 */
export async function cancelDeposit(
  transactionId: string,
  reason: string,
): Promise<ActionResult> {
  const session = await requireSession()
  if (!(await roleHasPermission(session.user.role, "deposit.cancel"))) {
    return { error: "You do not have permission to cancel payments." }
  }
  const trimmed = reason.trim()
  if (trimmed.length < 5) return { error: "Reason must be at least 5 characters." }

  const result: ActionResult = await prisma.$transaction(async (tx) => {
    const transaction = await tx.transaction.findUnique({
      where: { id: transactionId },
      select: {
        id: true,
        type: true,
        status: true,
        finalAmount: true,
        playerId: true,
        paymentPlatformId: true,
        offLedger: true,
        notes: true,
      },
    })
    if (!transaction || transaction.type !== "DEPOSIT") {
      return { error: "Payment not found." }
    }
    if (transaction.status === "CANCELLED") {
      return { error: "Already cancelled." }
    }
    if (transaction.status !== "COMPLETED") {
      return { error: `Cannot cancel a payment in status ${transaction.status}.` }
    }
    await tx.transaction.update({
      where: { id: transactionId },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        processedByUserId: session.user.id,
        notes: appendNote(
          transaction.notes,
          `Payment cancelled by "${session.user.username}". Reason: ${trimmed}`,
        ),
      },
    })
    await tx.playerNote.create({
      data: {
        playerId: transaction.playerId,
        body: `[Deposit ${transactionId} CANCELLED] ${trimmed}`,
        createdByUserId: session.user.id,
      },
    })
    await tx.transactionEvent.create({
      data: {
        transactionId,
        type: "DEPOSIT_CANCELLED",
        fromStatus: "COMPLETED",
        toStatus: "CANCELLED",
        previousFinalAmount: transaction.finalAmount,
        newFinalAmount: transaction.finalAmount,
        note: `Payment cancelled by "${session.user.username}". Reason: ${trimmed}`,
        actorUserId: session.user.id,
      },
    })
    // Player total always reverses (off-ledger deposits still count for the
    // player). The wallet cache only reverses for on-ledger deposits — an
    // off-ledger deposit was never in PlatformBalance, so touching it here
    // would wrongly subtract it twice.
    await decreasePlayerDeposits(tx, transaction.playerId, transaction.finalAmount)
    if (transaction.paymentPlatformId && !transaction.offLedger) {
      await adjustPlatformBalance(
        tx,
        transaction.paymentPlatformId,
        transaction.finalAmount.negated(),
      )
      await adjustPlatformDeposits(
        tx,
        transaction.paymentPlatformId,
        transaction.finalAmount.negated(),
        -1,
      )
    }
    return { success: true }
  })

  if ("error" in result) return result

  revalidateDepositViews()
  revalidatePath("/dashboard")
  await publishTransactionChange(transactionId, "CANCELLED")
  return { success: true }
}
