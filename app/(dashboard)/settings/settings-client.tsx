"use client"

import { useState, useTransition } from "react"
import {
  AlertTriangle,
  Minus,
  Plus,
  Settings,
  Trash2,
  Users,
} from "lucide-react"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { FlatCard, SilverButton } from "@/components/design/surface"
import { useC } from "@/lib/design/palette"
import type { RolePermissionMatrix } from "@/lib/permission-types"
import type { SidebarVisibilityMatrix } from "@/lib/sidebar-pages"
import {
  DEFAULT_MAX_PAGES,
  WHITELIST_ROLES,
  type WhitelistRole,
} from "../whitelist/constants"
import {
  clearWhitelistByRole,
  updateMaxPagesConfig,
} from "../whitelist/actions"
import { RolePermissionsCard } from "./role-permissions-card"
import { SidebarVisibilityCard } from "./sidebar-visibility-card"

const ROLE_COPY: Record<
  WhitelistRole,
  { title: string; description: string }
> = {
  SUPER_ADMIN: {
    title: "Super Admins",
    description: "Full system access and configuration",
  },
  ADMIN: {
    title: "Admins",
    description: "Administrative access and system oversight",
  },
  MANAGER: {
    title: "Managers",
    description: "Management access with oversight capabilities",
  },
  SUPERVISOR: {
    title: "Supervisors",
    description: "Shift oversight of executives and redeem approvals",
  },
  FINANCE: {
    title: "Finance",
    description: "Financial oversight and reporting access",
  },
  EXECUTIVE: {
    title: "Executives",
    description: "Frontline access limited to whitelisted pages",
  },
}

export function SettingsClient({
  whitelistLimits: initialWhitelistLimits,
  rolePermissions,
  sidebarVisibility,
}: {
  whitelistLimits: Record<WhitelistRole, number>
  rolePermissions: RolePermissionMatrix
  sidebarVisibility: SidebarVisibilityMatrix
}) {
  const C = useC()
  const router = useRouter()
  const [whitelistLimits, setWhitelistLimits] = useState(initialWhitelistLimits)
  const [roleToReset, setRoleToReset] = useState<WhitelistRole | null>(null)
  const [isPending, startTransition] = useTransition()

  const updateWhitelistLimit = (role: WhitelistRole, nextValue: number) => {
    const nextLimits = { ...whitelistLimits, [role]: nextValue }
    setWhitelistLimits(nextLimits)
    startTransition(async () => {
      const result = await updateMaxPagesConfig({ limits: nextLimits })
      if ("error" in result) {
        toast.error(result.error)
        router.refresh()
        return
      }
      toast.success(`${ROLE_COPY[role].title} limit updated`)
    })
  }

  const handleResetWhitelist = () => {
    if (!roleToReset) return
    startTransition(async () => {
      const result = await clearWhitelistByRole(roleToReset)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(
        `${ROLE_COPY[roleToReset].title} whitelist reset (${result.deletedCount ?? 0} removed)`,
      )
      setRoleToReset(null)
      router.refresh()
    })
  }

  return (
    <>
      <div className="mx-auto min-w-0 max-w-4xl space-y-6">
        <div className="space-y-2 text-center">
          <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
            <div
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border"
              style={{
                background: C.elevated,
                borderColor: C.border,
                color: C.elevatedInk,
                boxShadow: C.activeShadow,
              }}
            >
              <Settings className="h-5 w-5" />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl" style={{ color: C.ink }}>
              System Settings
            </h1>
            <span
              className="rounded-full border px-2.5 py-1 text-xs font-medium"
              style={{
                background: C.sunken,
                borderColor: C.border,
                color: C.inkMuted,
              }}
            >
              Super Admin Access
            </span>
          </div>
          <p className="text-sm" style={{ color: C.inkMuted }}>
            Configure system-wide settings and permissions
          </p>
        </div>

        <FlatCard title="Whitelist Management" icon={<Users className="h-4 w-4" />}>
          <div className="space-y-4">
            {WHITELIST_ROLES.map((role) => (
              <WhitelistLimitRow
                key={role}
                role={role}
                value={whitelistLimits[role] ?? DEFAULT_MAX_PAGES[role]}
                disabled={isPending}
                onChange={(nextValue) => updateWhitelistLimit(role, nextValue)}
                onReset={() => setRoleToReset(role)}
              />
            ))}
          </div>
        </FlatCard>

        <RolePermissionsCard initialMatrix={rolePermissions} />

        <SidebarVisibilityCard initialMatrix={sidebarVisibility} />
      </div>

      {roleToReset && (
        <div
          className="fixed inset-0 z-50 flex items-stretch justify-center p-2 sm:items-center sm:p-4"
          style={{ background: "rgba(0,0,0,0.45)" }}
          onClick={() => !isPending && setRoleToReset(null)}
        >
          <div
            className="flex max-h-[calc(100dvh-1rem)] w-full max-w-md flex-col overflow-hidden rounded-xl border"
            style={{
              background: C.surface,
              borderColor: C.border,
              boxShadow: C.tooltipShadow,
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="border-b px-5 py-4" style={{ borderColor: C.border }}>
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" style={{ color: C.neg }} />
                <h2 className="text-base font-semibold" style={{ color: C.ink }}>
                  Reset Whitelist
                </h2>
              </div>
            </div>
            <div className="p-5">
              <p className="text-sm" style={{ color: C.inkMuted }}>
                Reset the whitelist for{" "}
                <span className="font-medium" style={{ color: C.ink }}>
                  {ROLE_COPY[roleToReset].title}
                </span>
                ? This removes every whitelisted page for that role.
              </p>
            </div>
            <div
              className="flex flex-col gap-2 border-t px-4 py-3 sm:flex-row sm:px-5 [&>*]:flex-1"
              style={{ borderColor: C.border, background: C.sunken }}
            >
              <SilverButton
                type="button"
                className="w-full py-2 text-sm"
                disabled={isPending}
                onClick={() => setRoleToReset(null)}
              >
                Cancel
              </SilverButton>
              <SilverButton
                type="button"
                className="w-full py-2 text-sm"
                disabled={isPending}
                onClick={handleResetWhitelist}
              >
                Reset
              </SilverButton>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function WhitelistLimitRow({
  role,
  value,
  disabled,
  onChange,
  onReset,
}: {
  role: WhitelistRole
  value: number
  disabled: boolean
  onChange: (value: number) => void
  onReset: () => void
}) {
  const C = useC()
  const copy = ROLE_COPY[role]
  return (
    <div
      className="flex flex-col gap-4 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between"
      style={{ background: C.sunken, borderColor: C.border }}
    >
      <div className="flex items-start gap-3">
        <RowIcon>
          <Users className="h-4 w-4" />
        </RowIcon>
        <div>
          <h3 className="text-sm font-medium" style={{ color: C.ink }}>
            {copy.title}
          </h3>
          <p className="mt-1 text-sm" style={{ color: C.inkMuted }}>
            {copy.description}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="flex items-center gap-2">
          <IconButton
            icon={<Minus className="h-4 w-4" />}
            onClick={() => onChange(Math.max(0, value - 1))}
            disabled={disabled || value <= 0}
            label={`Decrease ${copy.title}`}
          />
          <div className="w-16 text-center text-sm font-semibold tabular-nums" style={{ color: C.ink }}>
            {value}
          </div>
          <IconButton
            icon={<Plus className="h-4 w-4" />}
            onClick={() => onChange(Math.min(100, value + 1))}
            disabled={disabled || value >= 100}
            label={`Increase ${copy.title}`}
          />
        </div>
        <SilverButton
          type="button"
          onClick={onReset}
          disabled={disabled}
          className="gap-2 px-4 py-2 text-sm"
        >
          <Trash2 className="h-4 w-4" />
          Reset
        </SilverButton>
      </div>
    </div>
  )
}

function RowIcon({ children }: { children: React.ReactNode }) {
  const C = useC()
  return (
    <span
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
      style={{
        background: C.elevated,
        borderColor: C.borderStrong,
        color: C.elevatedInk,
        boxShadow: C.activeShadow,
      }}
    >
      {children}
    </span>
  )
}

function IconButton({
  icon,
  onClick,
  disabled,
  label,
}: {
  icon: React.ReactNode
  onClick: () => void
  disabled: boolean
  label: string
}) {
  const C = useC()
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
      style={{
        background: C.elevated,
        color: C.elevatedInk,
        boxShadow: C.activeShadow,
      }}
    >
      {icon}
    </button>
  )
}
