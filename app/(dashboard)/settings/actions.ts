"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { getActiveSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"
import {
  PERMISSIONS,
  ROLE_PERMISSION_SETTING_KEY,
  type RolePermissionMatrix,
} from "@/lib/permission-types"
import {
  SIDEBAR_PAGE_KEYS,
  SIDEBAR_VISIBILITY_SETTING_KEY,
  type SidebarPageKey,
  type SidebarVisibilityMatrix,
} from "@/lib/sidebar-pages"

type ActionResult = { success: true } | { error: string }

const upsertSchema = z.object({
  key: z.string().trim().min(1).max(120),
  value: z.unknown(),
})

const permissionListSchema = z.array(z.enum(PERMISSIONS))
const rolePermissionsSchema = z.object({
  SUPER_ADMIN: permissionListSchema,
  ADMIN: permissionListSchema,
  MANAGER: permissionListSchema,
  SUPERVISOR: permissionListSchema,
  FINANCE: permissionListSchema,
  EXECUTIVE: permissionListSchema,
})

async function requireSuperAdmin(): Promise<
  | { ok: true; userId: string }
  | { ok: false; error: string }
> {
  const { session, active } = await getActiveSession()
  if (!session?.user) return { ok: false, error: "Unauthorized" }
  if (!active) return { ok: false, error: "Your account has been disabled." }
  if (session.user.role !== "SUPER_ADMIN") {
    return { ok: false, error: "Only Super Admin can edit settings." }
  }
  return { ok: true, userId: session.user.id }
}

export async function upsertSetting(raw: {
  key: string
  value: unknown
}): Promise<ActionResult> {
  const guard = await requireSuperAdmin()
  if (!guard.ok) return { error: guard.error }
  const data = upsertSchema.parse(raw)

  await prisma.setting.upsert({
    where: { key: data.key },
    create: { key: data.key, value: data.value as never },
    update: { value: data.value as never },
  })

  revalidatePath("/settings")
  revalidatePath("/whitelist") // whitelist.maxPages lives here
  return { success: true }
}

export async function deleteSetting(key: string): Promise<ActionResult> {
  const guard = await requireSuperAdmin()
  if (!guard.ok) return { error: guard.error }
  await prisma.setting.delete({ where: { key } })
  revalidatePath("/settings")
  return { success: true }
}

export async function updateRolePermissions(
  raw: RolePermissionMatrix,
): Promise<ActionResult> {
  const guard = await requireSuperAdmin()
  if (!guard.ok) return { error: guard.error }
  const parsed = rolePermissionsSchema.parse(raw)
  if (!parsed.SUPER_ADMIN.includes("permissions.manage")) {
    return { error: "Super Admin must keep permission management access." }
  }

  await prisma.setting.upsert({
    where: { key: ROLE_PERMISSION_SETTING_KEY },
    create: { key: ROLE_PERMISSION_SETTING_KEY, value: parsed },
    update: { value: parsed },
  })

  revalidatePath("/settings")
  revalidatePath("/deposits")
  revalidatePath("/redeems")
  revalidatePath("/redeems/pending")
  revalidatePath("/redeems/approved")
  revalidatePath("/redeems/completed")
  revalidatePath("/staff")
  revalidatePath("/staff/disable")
  return { success: true }
}

const pageKeyListSchema = z.array(
  z.enum(SIDEBAR_PAGE_KEYS as [SidebarPageKey, ...SidebarPageKey[]]),
)
const sidebarVisibilitySchema = z.object({
  SUPER_ADMIN: pageKeyListSchema,
  ADMIN: pageKeyListSchema,
  MANAGER: pageKeyListSchema,
  SUPERVISOR: pageKeyListSchema,
  FINANCE: pageKeyListSchema,
  EXECUTIVE: pageKeyListSchema,
})

export async function updateSidebarVisibility(
  raw: SidebarVisibilityMatrix,
): Promise<ActionResult> {
  const guard = await requireSuperAdmin()
  if (!guard.ok) return { error: guard.error }
  const parsed = sidebarVisibilitySchema.parse(raw)

  await prisma.setting.upsert({
    where: { key: SIDEBAR_VISIBILITY_SETTING_KEY },
    create: { key: SIDEBAR_VISIBILITY_SETTING_KEY, value: parsed },
    update: { value: parsed },
  })

  // The matrix is read in the dashboard layout, which wraps every page.
  revalidatePath("/", "layout")
  return { success: true }
}
