import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/session"

/**
 * Lightweight endpoint used by navigator.sendBeacon() when a tab closes
 * mid-edit. sendBeacon ships a small FormData POST that the browser
 * commits even as the tab unloads.
 *
 * Accepts: { transactionId, lockType: "pending" | "approved" }
 * Deletes the lock if it belongs to the current user. Silent no-op otherwise.
 */
export async function POST(req: Request) {
  const session = await getSession()
  if (!session?.user) return new NextResponse("Unauthorized", { status: 401 })

  const form = await req.formData().catch(() => null)
  const transactionId = form?.get("transactionId")?.toString()
  const lockType = form?.get("lockType")?.toString()
  if (!transactionId || (lockType !== "pending" && lockType !== "approved")) {
    return new NextResponse("Bad request", { status: 400 })
  }

  if (lockType === "pending") {
    await prisma.pendingRedeemLock.deleteMany({
      where: { transactionId, userId: session.user.id },
    })
  } else {
    await prisma.approvedRedeemLock.deleteMany({
      where: { transactionId, userId: session.user.id },
    })
  }

  return NextResponse.json({ ok: true })
}
