import { NextResponse } from "next/server"
import { reapStaleLocks } from "@/lib/redeem-locks"

/**
 * Vercel Cron endpoint — invoked every 5 minutes per vercel.json.
 *
 * Vercel cron requests include an Authorization: Bearer <CRON_SECRET> header
 * when CRON_SECRET is set. We reject unauthenticated callers in production
 * so this can't be triggered externally.
 */
export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET
  if (cronSecret) {
    const auth = req.headers.get("authorization")
    if (auth !== `Bearer ${cronSecret}`) {
      return new NextResponse("Unauthorized", { status: 401 })
    }
  }

  const result = await reapStaleLocks()
  return NextResponse.json({
    ok: true,
    ...result,
    at: new Date().toISOString(),
  })
}
