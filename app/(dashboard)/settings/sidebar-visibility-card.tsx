"use client"

import { Fragment, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Checkbox } from "@/components/ui/checkbox"
import { FlatCard, SilverButton } from "@/components/design/surface"
import { useC } from "@/lib/design/palette"
import { ROLES, ROLE_LABELS, type RoleName } from "@/lib/permission-types"
import {
  LOCKED_VISIBLE_PAGES,
  PERMISSION_GATED_PAGES,
  SIDEBAR_CATEGORIES,
  SIDEBAR_PAGE_BY_KEY,
  type SidebarPageKey,
  type SidebarVisibilityMatrix,
} from "@/lib/sidebar-pages"
import { updateSidebarVisibility } from "./actions"

export function SidebarVisibilityCard({
  initialMatrix,
}: {
  initialMatrix: SidebarVisibilityMatrix
}) {
  const C = useC()
  const [matrix, setMatrix] = useState<SidebarVisibilityMatrix>(initialMatrix)
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  const isLocked = (role: RoleName, key: SidebarPageKey) =>
    role === "SUPER_ADMIN" || LOCKED_VISIBLE_PAGES.includes(key)

  const toggle = (role: RoleName, key: SidebarPageKey) => {
    if (isLocked(role, key)) return
    setMatrix((current) => {
      const enabled = current[role].includes(key)
      return {
        ...current,
        [role]: enabled
          ? current[role].filter((item) => item !== key)
          : [...current[role], key],
      }
    })
  }

  // Select-all for a category: turn every toggleable page in the category on,
  // or off if they are already all on. Locked pages are left untouched.
  const toggleCategory = (role: RoleName, keys: SidebarPageKey[]) => {
    setMatrix((current) => {
      const toggleable = keys.filter((key) => !isLocked(role, key))
      if (toggleable.length === 0) return current
      const allOn = toggleable.every((key) => current[role].includes(key))
      const next = new Set(current[role])
      for (const key of toggleable) {
        if (allOn) next.delete(key)
        else next.add(key)
      }
      return { ...current, [role]: [...next] }
    })
  }

  const handleSave = () => {
    startTransition(async () => {
      const result = await updateSidebarVisibility(matrix)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success("Sidebar visibility saved")
      router.refresh()
    })
  }

  return (
    <FlatCard title="Sidebar Visibility">
      <div className="space-y-4">
        <p className="text-sm" style={{ color: C.inkMuted }}>
          Choose which pages each role can see in the sidebar. Hidden pages are
          also blocked if the user opens the link directly. Tick a category row
          to toggle all of its pages at once. Super Admin always sees everything,
          and Dashboard stays visible for everyone. Staff pages still require
          their own permission.
        </p>
        <div
          className="w-full min-w-0 max-w-full overflow-hidden rounded-lg border"
          style={{ borderColor: C.border }}
        >
          <div className="block w-full min-w-0 overflow-x-auto">
            <table className="w-max min-w-[760px] text-sm">
              <thead>
                <tr
                  className="border-b"
                  style={{ borderColor: C.border, background: C.sunken }}
                >
                  <th className="px-4 py-3 text-left font-medium">Page</th>
                  {ROLES.map((role) => (
                    <th key={role} className="px-3 py-3 text-center font-medium">
                      {ROLE_LABELS[role]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SIDEBAR_CATEGORIES.map((category) => (
                  <Fragment key={category.id}>
                    {/* Category row — select-all per role */}
                    <tr
                      className="border-b"
                      style={{ borderColor: C.border, background: C.elevated }}
                    >
                      <td
                        className="px-4 py-2 text-xs font-semibold uppercase tracking-wider"
                        style={{ color: C.elevatedInk }}
                      >
                        {category.label}
                      </td>
                      {ROLES.map((role) => {
                        const visibleCount = category.keys.filter((key) =>
                          matrix[role].includes(key),
                        ).length
                        const checkState: boolean | "indeterminate" =
                          visibleCount === category.keys.length
                            ? true
                            : visibleCount === 0
                              ? false
                              : "indeterminate"
                        const allLocked = category.keys.every((key) =>
                          isLocked(role, key),
                        )
                        return (
                          <td
                            key={`${role}-${category.id}`}
                            className="px-3 py-2 text-center"
                          >
                            <Checkbox
                              checked={checkState}
                              disabled={isPending || allLocked}
                              onCheckedChange={() =>
                                toggleCategory(role, category.keys)
                              }
                              aria-label={`${role}: toggle all ${category.label} pages`}
                            />
                          </td>
                        )
                      })}
                    </tr>
                    {/* Page rows */}
                    {category.keys.map((key) => {
                      const page = SIDEBAR_PAGE_BY_KEY[key]
                      return (
                        <tr
                          key={key}
                          className="border-b last:border-b-0"
                          style={{ borderColor: C.border }}
                        >
                          <td className="px-4 py-3 pl-8">
                            {page.label}
                            {PERMISSION_GATED_PAGES.includes(key) && (
                              <span
                                className="ml-2 text-xs"
                                style={{ color: C.inkSubtle }}
                              >
                                (needs permission)
                              </span>
                            )}
                          </td>
                          {ROLES.map((role) => {
                            const checked = matrix[role].includes(key)
                            const locked = isLocked(role, key)
                            return (
                              <td
                                key={`${role}-${key}`}
                                className="px-3 py-3 text-center"
                              >
                                <Checkbox
                                  checked={checked}
                                  disabled={isPending || locked}
                                  onCheckedChange={() => toggle(role, key)}
                                  aria-label={`${role} can see ${page.label}`}
                                />
                              </td>
                            )
                          })}
                        </tr>
                      )
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="flex justify-end">
          <SilverButton
            onClick={handleSave}
            disabled={isPending}
            className="px-4 py-2 text-sm"
          >
            {isPending ? "Saving..." : "Save visibility"}
          </SilverButton>
        </div>
      </div>
    </FlatCard>
  )
}
