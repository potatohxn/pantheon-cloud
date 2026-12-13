"use server"

import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/session"
import { isExecutive } from "@/lib/permission-types"

export type PlayerSearchResult = {
  playerId: string
  playerName: string
  playerUsername: string | null
  facebookPageId: string | null
  facebookPageName: string | null
  matchType: "name" | "username" | "gamingUsername"
  matchGameName?: string
  matchGamingUsername?: string
  matchCredentialId?: string
  matchGameId?: string
}

/**
 * Universal player search with three prefix modes:
 *   plain → players.name ILIKE
 *   @term → players.username ILIKE
 *   !term → playerCredentials.gamingUsername ILIKE (joined back to player)
 *
 * Scoped to the executive's whitelisted FB pages for the EXECUTIVE role
 * (all other roles search every page). Empty/short queries return [].
 */
export async function searchPlayers(
  query: string,
  options: { scopeAllPages?: boolean; facebookPageId?: string } = {},
): Promise<PlayerSearchResult[]> {
  const session = await getSession()
  if (!session?.user) throw new Error("Unauthorized")

  const trimmed = query.trim()
  if (trimmed.length < 2) return []

  // Determine which FB pages this user may search within.
  // Every role except EXECUTIVE can see every page; an executive is ALWAYS
  // gated by their per-user whitelist — scopeAllPages cannot lift this for an
  // executive (it only matters for other roles, who are already unscoped).
  const bypassWhitelist = !isExecutive(session.user.role)
  let allowedPageIds: string[] | null = null
  if (!bypassWhitelist) {
    const whitelist = await prisma.agentFacebookWhitelist.findMany({
      where: { agentUserId: session.user.id },
      select: { facebookPageId: true },
    })
    allowedPageIds = whitelist.map((w) => w.facebookPageId)
    if (allowedPageIds.length === 0) return []
  }
  if (options.facebookPageId) {
    if (allowedPageIds && !allowedPageIds.includes(options.facebookPageId)) return []
    allowedPageIds = [options.facebookPageId]
  }

  // Direct ID lookup: a pasted player ID (cuid) or profile URL
  // (…/playerbase/<id>) resolves straight to that player.
  const urlMatch = trimmed.match(/playerbase\/([a-z0-9]+)/i)
  // Digit requirement keeps long single-word names from being mistaken for ids.
  const idTerm =
    urlMatch?.[1] ??
    (/^c[a-z0-9]{20,}$/i.test(trimmed) && /\d/.test(trimmed) ? trimmed : null)
  if (idTerm) {
    const p = await prisma.player.findUnique({
      where: { id: idTerm },
      select: {
        id: true,
        name: true,
        username: true,
        facebookPageId: true,
        facebookPage: { select: { id: true, name: true } },
      },
    })
    if (!p) return []
    if (allowedPageIds && (!p.facebookPageId || !allowedPageIds.includes(p.facebookPageId))) {
      return []
    }
    return [
      {
        playerId: p.id,
        playerName: p.name,
        playerUsername: p.username,
        facebookPageId: p.facebookPageId,
        facebookPageName: p.facebookPage?.name ?? null,
        matchType: "name",
      },
    ]
  }

  // Mode discrimination.
  let mode: "name" | "username" | "gamingUsername"
  let term: string
  if (trimmed.startsWith("@")) {
    mode = "username"
    term = trimmed.slice(1)
  } else if (trimmed.startsWith("!")) {
    mode = "gamingUsername"
    term = trimmed.slice(1)
  } else {
    mode = "name"
    term = trimmed
  }
  if (term.length < 2) return []

  if (mode === "name" || mode === "username") {
    const players = await prisma.player.findMany({
      where: {
        AND: [
          allowedPageIds ? { facebookPageId: { in: allowedPageIds } } : {},
          mode === "name"
            ? { name: { contains: term, mode: "insensitive" } }
            : { username: { contains: term, mode: "insensitive" } },
        ],
      },
      take: 20,
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        username: true,
        facebookPageId: true,
        facebookPage: { select: { id: true, name: true } },
      },
    })
    return players.map((p) => ({
      playerId: p.id,
      playerName: p.name,
      playerUsername: p.username,
      facebookPageId: p.facebookPageId,
      facebookPageName: p.facebookPage?.name ?? null,
      matchType: mode,
    }))
  }

  // gamingUsername mode — search credentials, join back.
  const creds = await prisma.playerCredential.findMany({
    where: {
      gamingUsername: { contains: term, mode: "insensitive" },
      ...(allowedPageIds
        ? { player: { facebookPageId: { in: allowedPageIds } } }
        : {}),
    },
    take: 20,
    include: {
      player: {
        select: {
          id: true,
          name: true,
          username: true,
          facebookPageId: true,
          facebookPage: { select: { id: true, name: true } },
        },
      },
      game: { select: { id: true, name: true } },
    },
  })
  return creds.map((c) => ({
    playerId: c.player.id,
    playerName: c.player.name,
    playerUsername: c.player.username,
    facebookPageId: c.player.facebookPageId,
    facebookPageName: c.player.facebookPage?.name ?? null,
    matchType: "gamingUsername" as const,
    matchGameName: c.game.name,
    matchGamingUsername: c.gamingUsername,
    matchCredentialId: c.id,
    matchGameId: c.gameId,
  }))
}
