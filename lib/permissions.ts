import "server-only"

import { cache } from "react"
import { prisma } from "@/lib/prisma"
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSIONS,
  ROLE_PERMISSION_SETTING_KEY,
  ROLES,
  type PermissionKey,
  type RoleName,
  type RolePermissionMatrix,
} from "@/lib/permission-types"

function normalizeMatrix(value: unknown): RolePermissionMatrix {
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
        (permission): permission is PermissionKey =>
          typeof permission === "string" &&
          (PERMISSIONS as readonly string[]).includes(permission),
      )
      const fallback = DEFAULT_ROLE_PERMISSIONS[role]
      const merged = hasConfiguredRole ? valid : fallback
      const withSuperAdminGuard =
        role === "SUPER_ADMIN"
          ? Array.from(new Set([...merged, "permissions.manage"]))
          : merged
      return [role, withSuperAdminGuard]
    }),
  ) as RolePermissionMatrix
}

export const getRolePermissionMatrix = cache(async (): Promise<RolePermissionMatrix> => {
  const row = await prisma.setting.findUnique({
    where: { key: ROLE_PERMISSION_SETTING_KEY },
  })
  return normalizeMatrix(row?.value)
})

export async function roleHasPermission(
  role: string,
  permission: PermissionKey,
): Promise<boolean> {
  if (!(ROLES as readonly string[]).includes(role)) return false
  const matrix = await getRolePermissionMatrix()
  return matrix[role as RoleName].includes(permission)
}

export async function getPermissionsForRole(
  role: string,
): Promise<Record<PermissionKey, boolean>> {
  const allowed =
    (ROLES as readonly string[]).includes(role)
      ? (await getRolePermissionMatrix())[role as RoleName]
      : []
  return Object.fromEntries(
    PERMISSIONS.map((permission) => [permission, allowed.includes(permission)]),
  ) as Record<PermissionKey, boolean>
}
