"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Checkbox } from "@/components/ui/checkbox"
import { FlatCard, SilverButton } from "@/components/design/surface"
import { useC } from "@/lib/design/palette"
import {
  PERMISSIONS,
  PERMISSION_LABELS,
  ROLES,
  ROLE_LABELS,
  type PermissionKey,
  type RoleName,
  type RolePermissionMatrix,
} from "@/lib/permission-types"
import { updateRolePermissions } from "./actions"

export function RolePermissionsCard({
  initialMatrix,
}: {
  initialMatrix: RolePermissionMatrix
}) {
  const C = useC()
  const [matrix, setMatrix] = useState<RolePermissionMatrix>(initialMatrix)
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  const toggle = (role: RoleName, permission: PermissionKey) => {
    if (role === "SUPER_ADMIN" && permission === "permissions.manage") return
    setMatrix((current) => {
      const enabled = current[role].includes(permission)
      return {
        ...current,
        [role]: enabled
          ? current[role].filter((item) => item !== permission)
          : [...current[role], permission],
      }
    })
  }

  const handleSave = () => {
    startTransition(async () => {
      const result = await updateRolePermissions(matrix)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success("Role permissions saved")
      router.refresh()
    })
  }

  return (
    <FlatCard title="Role Permissions">
      <div className="space-y-4">
        <p className="text-sm" style={{ color: C.inkMuted }}>
          Control operational actions by role. Super Admin always keeps permission management access.
        </p>
        <div className="w-full min-w-0 max-w-full overflow-hidden rounded-lg border" style={{ borderColor: C.border }}>
          <div className="block w-full min-w-0 overflow-x-auto">
            <table className="w-max min-w-[760px] text-sm">
            <thead>
              <tr className="border-b" style={{ borderColor: C.border, background: C.sunken }}>
                <th className="px-4 py-3 text-left font-medium">Permission</th>
                {ROLES.map((role) => (
                  <th key={role} className="px-3 py-3 text-center font-medium">
                    {ROLE_LABELS[role]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PERMISSIONS.map((permission) => (
                <tr
                  key={permission}
                  className="border-b last:border-b-0"
                  style={{ borderColor: C.border }}
                >
                  <td className="px-4 py-3">{PERMISSION_LABELS[permission]}</td>
                  {ROLES.map((role) => {
                    const checked = matrix[role].includes(permission)
                    const locked =
                      role === "SUPER_ADMIN" && permission === "permissions.manage"
                    return (
                      <td key={`${role}-${permission}`} className="px-3 py-3 text-center">
                        <Checkbox
                          checked={checked}
                          disabled={isPending || locked}
                          onCheckedChange={() => toggle(role, permission)}
                          aria-label={`${role} ${PERMISSION_LABELS[permission]}`}
                        />
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
            </table>
          </div>
        </div>
        <div className="flex justify-end">
          <SilverButton onClick={handleSave} disabled={isPending} className="px-4 py-2 text-sm">
            {isPending ? "Saving..." : "Save permissions"}
          </SilverButton>
        </div>
      </div>
    </FlatCard>
  )
}
