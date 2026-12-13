"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { Prisma } from "@prisma/client"
import { requireActiveUser } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"
import { roleHasPermission } from "@/lib/permissions"
import { generateUsernameBase, nextSequencedUsername } from "@/lib/username-generator"

const playerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  username: z.string().trim().min(1).max(60).nullable(),
  facebookPageId: z.string().nullable(),
})

async function requireSession() {
  return requireActiveUser()
}

type ActionResult<T = unknown> = ({ success: true } & T) | { error: string }

export async function createPlayer(raw: {
  name: string
  username: string | null
  facebookPageId: string | null
}): Promise<ActionResult<{ playerId: string }>> {
  await requireSession()
  const data = playerSchema.parse(raw)

  try {
    const player = await prisma.player.create({ data })
    revalidatePath("/playerbase")
    return { success: true, playerId: player.id }
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return {
        error: "That username is already taken. Click Regenerate to pick the next available.",
      }
    }
    throw err
  }
}

export async function updatePlayer(
  id: string,
  raw: {
    name: string
    username: string | null
    facebookPageId: string | null
  },
): Promise<ActionResult> {
  await requireSession()
  const data = playerSchema.parse(raw)

  try {
    await prisma.player.update({ where: { id }, data })
    revalidatePath("/playerbase")
    revalidatePath(`/playerbase/${id}`)
    return { success: true }
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: "That username is already taken by another player." }
    }
    throw err
  }
}

const nameSchema = z.string().trim().min(1, "Name is required").max(120)

/**
 * Rename a player. Gated by the `player.name.edit` permission (Super Admin,
 * Admin, Manager by default). Every change is recorded in PlayerNameHistory —
 * that table is both the audit/activity log and the on-profile history feed.
 */
export async function editPlayerName(
  playerId: string,
  rawName: string,
): Promise<ActionResult<{ name: string }>> {
  const session = await requireSession()
  if (!(await roleHasPermission(session.user.role, "player.name.edit"))) {
    return { error: "You do not have permission to edit player names." }
  }

  const parsed = nameSchema.safeParse(rawName)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid name" }
  }
  const newName = parsed.data

  const player = await prisma.player.findUnique({
    where: { id: playerId },
    select: { name: true },
  })
  if (!player) return { error: "Player not found." }
  if (player.name === newName) {
    return { success: true, name: newName }
  }

  await prisma.$transaction([
    prisma.player.update({ where: { id: playerId }, data: { name: newName } }),
    prisma.playerNameHistory.create({
      data: {
        playerId,
        oldName: player.name,
        newName,
        changedByUserId: session.user.id,
      },
    }),
  ])

  revalidatePath("/playerbase")
  revalidatePath(`/playerbase/${playerId}`)
  return { success: true, name: newName }
}

export async function getPlayerNameHistory(playerId: string) {
  await requireSession()
  const rows = await prisma.playerNameHistory.findMany({
    where: { playerId },
    orderBy: { createdAt: "desc" },
    include: { changedBy: { select: { fullName: true, username: true } } },
  })
  return rows.map((row) => ({
    id: row.id,
    oldName: row.oldName,
    newName: row.newName,
    changedBy: row.changedBy.fullName ?? row.changedBy.username,
    createdAt: row.createdAt.toISOString(),
  }))
}

/**
 * Generate the next-available username for a name/page combo. Returns the
 * generated username plus the count of existing players sharing the base
 * (informational — UI can hint "N others with similar name on this page").
 */
export async function generatePlayerUsername(raw: {
  name: string
  facebookPageId: string
  skipUsernames?: string[]
}): Promise<
  | { success: true; username: string; siblingCount: number }
  | { error: string }
> {
  await requireSession()
  const name = raw.name.trim()
  if (!name) return { error: "Enter the player's name first." }

  const page = await prisma.facebookPage.findUnique({
    where: { id: raw.facebookPageId },
    select: { name: true },
  })
  if (!page) return { error: "Facebook page not found." }

  const base = generateUsernameBase(name, page.name)
  const taken = await prisma.player.findMany({
    where: { username: { startsWith: `${base}-` } },
    select: { username: true },
  })
  const username = nextSequencedUsername(
    base,
    [...taken.map((t) => t.username), ...(raw.skipUsernames ?? [])],
  )
  return { success: true, username, siblingCount: taken.length }
}

export async function deletePlayer(id: string) {
  await requireSession()

  const txCount = await prisma.transaction.count({ where: { playerId: id } })
  if (txCount > 0) {
    return {
      error: `Cannot delete — ${txCount} transaction${txCount === 1 ? "" : "s"} reference this player.`,
    }
  }

  await prisma.playerNote.deleteMany({ where: { playerId: id } })
  await prisma.player.delete({ where: { id } })
  revalidatePath("/playerbase")
  return { success: true }
}

export async function addPlayerNote(playerId: string, body: string) {
  const session = await requireSession()
  const trimmed = body.trim()
  if (!trimmed) return { error: "Note can't be empty" }
  if (trimmed.length > 2000) return { error: "Note too long (max 2000 chars)" }

  await prisma.playerNote.create({
    data: {
      playerId,
      body: trimmed,
      createdByUserId: session.user.id,
    },
  })
  revalidatePath(`/playerbase/${playerId}`)
  return { success: true }
}

export async function deletePlayerNote(noteId: string, playerId: string) {
  const session = await requireSession()
  if (
    session.user.role !== "ADMIN" &&
    session.user.role !== "MANAGER" &&
    session.user.role !== "SUPER_ADMIN"
  ) {
    return { error: "Only admin or manager can delete notes." }
  }
  await prisma.playerNote.delete({ where: { id: noteId } })
  revalidatePath(`/playerbase/${playerId}`)
  return { success: true }
}

const profileSchema = z.object({
  facebookUrl: z.string().trim().max(500).nullable(),
  instagramUrl: z.string().trim().max(500).nullable(),
})

export async function updatePlayerProfile(
  id: string,
  raw: { facebookUrl: string | null; instagramUrl: string | null },
): Promise<ActionResult> {
  const session = await requireSession()
  if (session.user.role !== "ADMIN" && session.user.role !== "SUPER_ADMIN") {
    return { error: "Only admin can edit profile URLs." }
  }
  const data = profileSchema.parse(raw)
  await prisma.player.update({
    where: { id },
    data: {
      facebookUrl: data.facebookUrl || null,
      instagramUrl: data.instagramUrl || null,
    },
  })
  revalidatePath(`/playerbase/${id}`)
  return { success: true }
}

// ============================================================================
// PlayerCredential CRUD
// ============================================================================

const credentialSchema = z.object({
  playerId: z.string().min(1),
  gameId: z.string().min(1),
  gamingUsername: z.string().trim().min(1, "Gaming username is required").max(120),
  gamingPassword: z.string().max(120).nullable(),
})

export async function getPlayerCredentials(playerId: string) {
  await requireSession()
  const credentials = await prisma.playerCredential.findMany({
    where: { playerId },
    include: { game: { select: { id: true, name: true } } },
    orderBy: { game: { name: "asc" } },
  })
  return credentials.map((c) => ({
    id: c.id,
    gameId: c.gameId,
    gameName: c.game.name,
    gamingUsername: c.gamingUsername,
    gamingPassword: c.gamingPassword,
  }))
}

export async function createPlayerCredential(raw: {
  playerId: string
  gameId: string
  gamingUsername: string
  gamingPassword: string | null
}): Promise<ActionResult> {
  await requireSession()
  const data = credentialSchema.parse(raw)

  try {
    await prisma.playerCredential.create({ data })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: "This player already has credentials for that game. Edit instead." }
    }
    throw err
  }

  revalidatePath("/playerbase")
  return { success: true }
}

export async function updatePlayerCredential(
  id: string,
  raw: { gamingUsername: string; gamingPassword: string | null },
): Promise<ActionResult> {
  await requireSession()
  const data = credentialSchema.partial().pick({ gamingUsername: true, gamingPassword: true }).parse(raw)
  if (!data.gamingUsername) return { error: "Gaming username is required" }

  await prisma.playerCredential.update({
    where: { id },
    data: { gamingUsername: data.gamingUsername, gamingPassword: data.gamingPassword ?? null },
  })

  revalidatePath("/playerbase")
  return { success: true }
}

export async function deletePlayerCredential(id: string): Promise<ActionResult> {
  await requireSession()
  await prisma.playerCredential.delete({ where: { id } })
  revalidatePath("/playerbase")
  return { success: true }
}
