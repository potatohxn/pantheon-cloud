"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { auth } from "@/auth"
import { getActiveSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"
import {
  OUTREACH_CONTACT_FILTER_KEYS,
  OUTREACH_SEGMENT_KEYS,
  OUTREACH_SORT_KEYS,
  canAccessPage,
  getApproachHistory,
  queryOutreach,
  type ApproachHistoryEvent,
  type OutreachContactFilter,
  type OutreachRow,
  type OutreachSegment,
  type OutreachSort,
} from "@/lib/marketing/outreach"

type ActionResult = { success: true } | { error: string }

const fetchSchema = z.object({
  facebookPageId: z.string().min(1),
  segment: z.string(),
  sort: z.string(),
  minDeposit: z.number().min(0).max(1_000_000_000),
  contactFilter: z.string(),
  offset: z.number().int().min(0).default(0),
  // Refresh after logging re-fetches everything already loaded in one go.
  limit: z.number().int().min(1).max(1000).default(200),
})

// Runs the outreach query for the selected filters. Called on demand when the
// agent clicks "Fetch Data" — nothing is queried until they do.
export async function fetchOutreach(
  input: unknown,
): Promise<{ rows: OutreachRow[]; total: number } | { error: string }> {
  const session = await auth()
  if (!session?.user) return { error: "Unauthorized" }

  const parsed = fetchSchema.safeParse(input)
  if (!parsed.success) return { error: "Invalid filters." }
  const { facebookPageId, minDeposit, offset, limit } = parsed.data

  if (!(await canAccessPage(session.user.id, session.user.role, facebookPageId))) {
    return { error: "You don't have access to this Facebook page." }
  }

  const segment = (OUTREACH_SEGMENT_KEYS as readonly string[]).includes(
    parsed.data.segment,
  )
    ? (parsed.data.segment as OutreachSegment)
    : "all"
  const sort = (OUTREACH_SORT_KEYS as readonly string[]).includes(parsed.data.sort)
    ? (parsed.data.sort as OutreachSort)
    : "net_desc"
  const contactFilter = (OUTREACH_CONTACT_FILTER_KEYS as readonly string[]).includes(
    parsed.data.contactFilter,
  )
    ? (parsed.data.contactFilter as OutreachContactFilter)
    : "all"

  return queryOutreach({
    facebookPageId,
    segment,
    sort,
    minDeposit,
    contactFilter,
    limit,
    offset,
  })
}

const historySchema = z.object({ playerId: z.string().min(1) })

// Full approach history for one player: every outreach attempt (with the
// agent's note) interleaved with their completed deposits. Access is checked
// against the player's own Facebook page, not a client-supplied one.
export async function fetchApproachHistory(
  input: unknown,
): Promise<{ events: ApproachHistoryEvent[] } | { error: string }> {
  const session = await auth()
  if (!session?.user) return { error: "Unauthorized" }

  const parsed = historySchema.safeParse(input)
  if (!parsed.success) return { error: "Invalid input." }

  const player = await prisma.player.findUnique({
    where: { id: parsed.data.playerId },
    select: { facebookPageId: true },
  })
  if (!player) return { error: "Player not found." }
  // Players without a page (facebookPageId null) are only visible to
  // oversight roles — canAccessPage("") is false for agents, true for them.
  if (
    !(await canAccessPage(
      session.user.id,
      session.user.role,
      player.facebookPageId ?? "",
    ))
  ) {
    return { error: "You don't have access to this player." }
  }

  return { events: await getApproachHistory(parsed.data.playerId) }
}

const logSchema = z.object({
  playerId: z.string().min(1),
  facebookPageId: z.string().min(1),
  outcome: z.enum([
    "REACHED_OUT",
    "CONVERTED",
    "NOT_INTERESTED",
    "UNREACHABLE",
    "DO_NOT_CONTACT",
  ]),
  note: z.string().max(2000).trim().nullable().optional(),
})

export async function logOutreach(input: unknown): Promise<ActionResult> {
  const { session, active } = await getActiveSession()
  if (!session?.user) return { error: "Unauthorized" }
  if (!active) return { error: "Your account has been disabled." }

  const parsed = logSchema.safeParse(input)
  if (!parsed.success) return { error: "Invalid outreach input." }
  const { playerId, facebookPageId, outcome, note } = parsed.data

  // Agents can only log against players on a page they own.
  if (!(await canAccessPage(session.user.id, session.user.role, facebookPageId))) {
    return { error: "You don't have access to this Facebook page." }
  }

  // suppressUntil is retired — the outreach list now filters purely on whether a
  // player has ever been contacted (see contactFilter in queryOutreach).
  await prisma.outreachLog.create({
    data: {
      playerId,
      agentId: session.user.id,
      facebookPageId,
      outcome,
      note: note?.trim() ? note.trim() : null,
      suppressUntil: null,
    },
  })

  revalidatePath("/marketing")
  return { success: true }
}
