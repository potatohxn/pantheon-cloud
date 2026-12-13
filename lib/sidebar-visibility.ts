import "server-only"

import { cache } from "react"
import { prisma } from "@/lib/prisma"
import { ROLES, type RoleName } from "@/lib/permission-types"
import {
  DEFAULT_SIDEBAR_VISIBILITY,
  LOCKED_VISIBLE_PAGES,
  SIDEBAR_PAGE_KEYS,
  SIDEBAR_VISIBILITY_SETTING_KEY,
  type SidebarPageKey,
  type SidebarVisibilityMatrix,
} from "@/lib/sidebar-pages"

function normalizeMatrix(value: unknown): SidebarVisibilityMatrix {
  const raw =
    value && typeof value === "object"
      ? (value as Partial<Record<RoleName, unknown>>)
      : {}

  return Object.fromEntries(
    ROLES.map((role) => {
      const hasConfiguredRole = Array.isArray(raw[role])
      const requested: unknown[] = hasConfiguredRole
        ? (raw[role] as unknown[])
        : []
      const valid = requested.filter(
        (key): key is SidebarPageKey =>
          typeof key === "string" &&
          (SIDEBAR_PAGE_KEYS as readonly string[]).includes(key),
      )
      const base = hasConfiguredRole ? valid : DEFAULT_SIDEBAR_VISIBILITY[role]
      // Super Admin always sees everything; locked pages are always visible.
      const resolved =
        role === "SUPER_ADMIN"
          ? [...SIDEBAR_PAGE_KEYS]
          : Array.from(new Set([...base, ...LOCKED_VISIBLE_PAGES]))
      return [role, resolved]
    }),
  ) as SidebarVisibilityMatrix
}

export const getSidebarVisibilityMatrix = cache(
  async (): Promise<SidebarVisibilityMatrix> => {
    const row = await prisma.setting.findUnique({
      where: { key: SIDEBAR_VISIBILITY_SETTING_KEY },
    })
    return normalizeMatrix(row?.value)
  },
)

export function isSidebarPageVisible(
  matrix: SidebarVisibilityMatrix,
  role: string,
  key: SidebarPageKey,
): boolean {
  if (!(ROLES as readonly string[]).includes(role)) return false
  return matrix[role as RoleName].includes(key)
}
