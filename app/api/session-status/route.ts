import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function GET() {
  const session = await getSession()
  if (!session?.user?.id) {
    return NextResponse.json(
      { active: false },
      {
        status: 401,
        headers: { "Cache-Control": "no-store" },
      },
    )
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { status: true },
  })

  return NextResponse.json(
    { active: user?.status === "ACTIVE" },
    { headers: { "Cache-Control": "no-store" } },
  )
}
