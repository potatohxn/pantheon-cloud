"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { Prisma } from "@prisma/client"
import { requireActiveUser } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"

const pageSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  agentUserId: z.string().nullable(),
  isActive: z.boolean(),
})

async function requireSession() {
  await requireActiveUser()
}

export async function createFacebookPage(raw: {
  name: string
  agentUserId: string | null
  isActive: boolean
}) {
  await requireSession()
  const data = pageSchema.parse(raw)

  try {
    await prisma.facebookPage.create({ data })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: "A Facebook page with that name already exists." }
    }
    throw err
  }

  revalidatePath("/facebook-pages")
  return { success: true }
}

export async function updateFacebookPage(
  id: string,
  raw: { name: string; agentUserId: string | null; isActive: boolean },
) {
  await requireSession()
  const data = pageSchema.parse(raw)

  try {
    await prisma.facebookPage.update({ where: { id }, data })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: "A Facebook page with that name already exists." }
    }
    throw err
  }

  revalidatePath("/facebook-pages")
  return { success: true }
}

export async function deleteFacebookPage(id: string) {
  await requireSession()

  const [txCount, playerCount] = await Promise.all([
    prisma.transaction.count({ where: { facebookPageId: id } }),
    prisma.player.count({ where: { facebookPageId: id } }),
  ])
  if (txCount > 0 || playerCount > 0) {
    const parts: string[] = []
    if (txCount > 0) parts.push(`${txCount} transaction${txCount === 1 ? "" : "s"}`)
    if (playerCount > 0) parts.push(`${playerCount} player${playerCount === 1 ? "" : "s"}`)
    return {
      error: `Cannot delete — ${parts.join(" and ")} reference this page. Deactivate it instead.`,
    }
  }

  await prisma.facebookPage.delete({ where: { id } })
  revalidatePath("/facebook-pages")
  return { success: true }
}
