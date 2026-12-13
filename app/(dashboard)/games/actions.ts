"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { roleHasPermission } from "@/lib/permissions"
import { requireActiveUser } from "@/lib/auth-guard"

const gameSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  isActive: z.boolean(),
})

async function requireSession() {
  return requireActiveUser()
}

export async function createGame(raw: { name: string; isActive: boolean }) {
  const session = await requireSession()
  if (!(await roleHasPermission(session.user.role, "game.create"))) {
    return { error: "You do not have permission to add games." }
  }
  const data = gameSchema.parse(raw)

  try {
    await prisma.game.create({ data })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: "A game with that name already exists." }
    }
    throw err
  }

  revalidatePath("/games")
  return { success: true }
}

export async function updateGame(
  id: string,
  raw: { name: string; isActive: boolean },
) {
  await requireSession()
  const data = gameSchema.parse(raw)

  try {
    await prisma.game.update({ where: { id }, data })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: "A game with that name already exists." }
    }
    throw err
  }

  revalidatePath("/games")
  return { success: true }
}

export async function deleteGame(id: string) {
  await requireSession()

  const txCount = await prisma.transaction.count({ where: { gameId: id } })
  if (txCount > 0) {
    return {
      error: `Cannot delete — ${txCount} transaction${txCount === 1 ? "" : "s"} reference this game. Deactivate it instead.`,
    }
  }

  await prisma.game.delete({ where: { id } })
  revalidatePath("/games")
  return { success: true }
}
