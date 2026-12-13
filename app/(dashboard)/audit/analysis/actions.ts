"use server"

import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { Prisma } from "@prisma/client"
import { getActiveSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"
import { roleHasPermission } from "@/lib/permissions"
import {
  ANALYSIS_PRESETS_SETTING_KEY,
  PRESET_NAME_MAX,
  type AnalysisPreset,
} from "@/lib/analysis-presets"

// All preset CRUD upserts a single JSON row in the Setting table
// (key = "analysis.presets"). It never touches transactions, players, pages, or
// any other domain data.

type PresetsResult =
  | { success: true; presets: AnalysisPreset[] }
  | { error: string }

// Schema for the stored blob — used to validate what we read back out.
const storedPresetSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(PRESET_NAME_MAX),
  pageIds: z.array(z.string().min(1)),
})
const storedPresetsSchema = z.array(storedPresetSchema)

// Schema for create/update input from the client.
const inputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(PRESET_NAME_MAX),
  pageIds: z.array(z.string().min(1)).min(1, "Pick at least one Facebook page"),
})

// Gated by the "analysis.presets.manage" permission (configurable per role in
// Settings → Role Permissions), not a hardcoded role.
async function requireManager(): Promise<{ ok: true } | { ok: false; error: string }> {
  const { session, active } = await getActiveSession()
  if (!session?.user) return { ok: false, error: "Unauthorized" }
  if (!active) return { ok: false, error: "Your account has been disabled." }
  const allowed = await roleHasPermission(
    session.user.role,
    "analysis.presets.manage",
  )
  if (!allowed) {
    return { ok: false, error: "You don't have permission to manage presets." }
  }
  return { ok: true }
}

async function readPresets(): Promise<AnalysisPreset[]> {
  const row = await prisma.setting.findUnique({
    where: { key: ANALYSIS_PRESETS_SETTING_KEY },
  })
  if (!row) return []
  const parsed = storedPresetsSchema.safeParse(row.value)
  return parsed.success ? parsed.data : []
}

// Read → mutate → write the shared presets blob inside ONE Serializable
// transaction. The whole preset list lives in a single Setting row, so a plain
// read-then-write would let two admins editing concurrently clobber each other
// (and defeat the duplicate-name check). The mutate callback runs against the
// transactionally-read list and returns either the next list or an error.
// Retries a few times on a serialization conflict, then gives up cleanly.
async function mutatePresets(
  mutate: (current: AnalysisPreset[]) => AnalysisPreset[] | { error: string },
): Promise<PresetsResult> {
  for (let attempt = 0; ; attempt++) {
    try {
      const outcome = await prisma.$transaction(
        async (tx): Promise<PresetsResult> => {
          const row = await tx.setting.findUnique({
            where: { key: ANALYSIS_PRESETS_SETTING_KEY },
          })
          const current = row
            ? (storedPresetsSchema.safeParse(row.value).data ?? [])
            : []
          const result = mutate(current)
          if (!Array.isArray(result)) return result // { error }
          await tx.setting.upsert({
            where: { key: ANALYSIS_PRESETS_SETTING_KEY },
            create: {
              key: ANALYSIS_PRESETS_SETTING_KEY,
              value: result as unknown as Prisma.InputJsonValue,
            },
            update: { value: result as unknown as Prisma.InputJsonValue },
          })
          return { success: true, presets: result }
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      )
      // Presets are surfaced on both audit pages — revalidate both on success.
      if ("success" in outcome) {
        revalidatePath("/audit/analysis")
        revalidatePath("/audit/shift-analysis")
      }
      return outcome
    } catch (err) {
      // P2034 = transaction write conflict / deadlock — retry a couple of times.
      if (
        attempt < 2 &&
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2034"
      ) {
        continue
      }
      throw err
    }
  }
}

// Keep only ids that still exist as Facebook pages (defensive — the picker only
// ever offers real pages, but a page could be removed between sessions). We do
// NOT require isActive: a deactivated page still has historical audit data the
// preset should keep surfacing.
async function existingPageIds(pageIds: string[]): Promise<string[]> {
  const unique = Array.from(new Set(pageIds))
  if (unique.length === 0) return []
  const rows = await prisma.facebookPage.findMany({
    where: { id: { in: unique } },
    select: { id: true },
  })
  const present = new Set(rows.map((r) => r.id))
  return unique.filter((id) => present.has(id))
}

/** Read presets for the analysis page. Returns [] when unset or malformed. */
export async function getAnalysisPresets(): Promise<AnalysisPreset[]> {
  return readPresets()
}

export async function createAnalysisPreset(raw: {
  name: string
  pageIds: string[]
}): Promise<PresetsResult> {
  const guard = await requireManager()
  if (!guard.ok) return { error: guard.error }

  const parsed = inputSchema.safeParse(raw)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid preset." }
  }
  const { name } = parsed.data
  const pageIds = await existingPageIds(parsed.data.pageIds)
  if (pageIds.length === 0) return { error: "Pick at least one Facebook page." }

  return mutatePresets((current) => {
    if (current.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      return { error: "A preset with that name already exists." }
    }
    return [...current, { id: randomUUID(), name, pageIds }]
  })
}

export async function updateAnalysisPreset(
  id: string,
  raw: { name: string; pageIds: string[] },
): Promise<PresetsResult> {
  const guard = await requireManager()
  if (!guard.ok) return { error: guard.error }

  const parsed = inputSchema.safeParse(raw)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid preset." }
  }
  const { name } = parsed.data
  const pageIds = await existingPageIds(parsed.data.pageIds)
  if (pageIds.length === 0) return { error: "Pick at least one Facebook page." }

  return mutatePresets((current) => {
    if (!current.some((p) => p.id === id)) return { error: "Preset not found." }
    if (
      current.some(
        (p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      return { error: "A preset with that name already exists." }
    }
    return current.map((p) => (p.id === id ? { ...p, name, pageIds } : p))
  })
}

export async function deleteAnalysisPreset(id: string): Promise<PresetsResult> {
  const guard = await requireManager()
  if (!guard.ok) return { error: guard.error }

  return mutatePresets((current) => {
    const next = current.filter((p) => p.id !== id)
    if (next.length === current.length) return { error: "Preset not found." }
    return next
  })
}
