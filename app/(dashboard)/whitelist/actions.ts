"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { Prisma } from "@prisma/client"
import { requireActiveUser } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"
import { roleHasPermission } from "@/lib/permissions"
import { roleLabel } from "@/lib/permission-types"
import {
  DEFAULT_MAX_PAGES,
  SETTING_KEY_MAX_PAGES,
  WHITELIST_ROLES,
  type WhitelistRole,
} from "./constants"

type ActionResult = { success: true } | { error: string }

const addPageSchema = z.object({
  agentUserId: z.string().min(1),
  facebookPageId: z.string().min(1),
})

const limitsSchema = z.object({
  limits: z.record(z.enum(WHITELIST_ROLES), z.number().int().min(0).max(1000)),
})

// Assigning pages to agents is a management action — only users with the
// `whitelist.manage` permission (Manager/Admin by default) or Super Admin may
// mutate any agent's whitelist or the per-role limits.
async function requireWhitelistManage() {
  const session = await requireActiveUser()
  const allowed =
    session.user.role === "SUPER_ADMIN" ||
    (await roleHasPermission(session.user.role, "whitelist.manage"))
  if (!allowed) throw new Error("Forbidden")
  return session
}

export async function getMaxPagesConfig(): Promise<Record<WhitelistRole, number>> {
  const row = await prisma.setting.findUnique({ where: { key: SETTING_KEY_MAX_PAGES } })
  if (!row) return { ...DEFAULT_MAX_PAGES }
  return { ...DEFAULT_MAX_PAGES, ...(row.value as Record<WhitelistRole, number>) }
}

export async function updateMaxPagesConfig(
  raw: { limits: Partial<Record<WhitelistRole, number>> },
): Promise<ActionResult> {
  await requireWhitelistManage()
  const parsed = limitsSchema.parse({
    limits: { ...DEFAULT_MAX_PAGES, ...raw.limits },
  })

  await prisma.setting.upsert({
    where: { key: SETTING_KEY_MAX_PAGES },
    create: { key: SETTING_KEY_MAX_PAGES, value: parsed.limits },
    update: { value: parsed.limits },
  })

  revalidatePath("/whitelist")
  return { success: true }
}

export async function addPageToAgentWhitelist(
  raw: { agentUserId: string; facebookPageId: string },
): Promise<ActionResult> {
  await requireWhitelistManage()
  const data = addPageSchema.parse(raw)

  const agent = await prisma.user.findUnique({ where: { id: data.agentUserId } })
  if (!agent) return { error: "Executive not found" }

  const limits = await getMaxPagesConfig()
  const max = limits[agent.role] ?? DEFAULT_MAX_PAGES[agent.role]
  const current = await prisma.agentFacebookWhitelist.count({
    where: { agentUserId: data.agentUserId },
  })
  if (current >= max) {
    return {
      error: `Executive already has ${current} pages — max is ${max} for the ${roleLabel(agent.role)} role.`,
    }
  }

  try {
    await prisma.agentFacebookWhitelist.create({ data })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: "This page is already on the executive's whitelist." }
    }
    throw err
  }

  revalidatePath("/whitelist")
  return { success: true }
}

export async function removePageFromAgentWhitelist(
  agentUserId: string,
  facebookPageId: string,
): Promise<ActionResult> {
  await requireWhitelistManage()
  await prisma.agentFacebookWhitelist.delete({
    where: {
      agentUserId_facebookPageId: { agentUserId, facebookPageId },
    },
  })
  revalidatePath("/whitelist")
  return { success: true }
}

export async function clearWhitelistByRole(
  role: WhitelistRole,
): Promise<(ActionResult & { deletedCount?: number })> {
  await requireWhitelistManage()
  const usersInRole = await prisma.user.findMany({
    where: { role },
    select: { id: true },
  })
  if (usersInRole.length === 0) return { success: true, deletedCount: 0 }

  const result = await prisma.agentFacebookWhitelist.deleteMany({
    where: { agentUserId: { in: usersInRole.map((u) => u.id) } },
  })

  revalidatePath("/whitelist")
  return { success: true, deletedCount: result.count }
}
