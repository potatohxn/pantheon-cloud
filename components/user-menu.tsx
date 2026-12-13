"use client"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  BriefcaseBusiness,
  ClipboardCheck,
  Crown,
  MessagesSquare,
  LogOut,
  ShieldCheck,
  UserRound,
  Wallet,
  type LucideIcon,
} from "lucide-react"
import { signOutAction } from "@/app/actions/auth"
import { useC } from "@/lib/design/palette"

type UserMenuProps = {
  username: string
  role: string
}

const ROLE_ICONS: Record<string, LucideIcon> = {
  SUPER_ADMIN: Crown,
  ADMIN: ShieldCheck,
  MANAGER: BriefcaseBusiness,
  SUPERVISOR: ClipboardCheck,
  FINANCE: Wallet,
  EXECUTIVE: MessagesSquare,
}

export function UserMenu({ username, role }: UserMenuProps) {
  const C = useC()
  const RoleIcon = ROLE_ICONS[role] ?? UserRound
  const roleLabel = role
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          suppressHydrationWarning
          type="button"
          aria-label={`${roleLabel} menu`}
          title={`${roleLabel} menu`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors hover:brightness-110"
          style={{
            background: C.sunken,
            borderColor: C.borderStrong,
            color: C.ink,
          }}
        >
          <span
            className="inline-flex h-5 w-5 items-center justify-center"
            style={{ color: C.ink }}
            title={roleLabel}
            aria-label={roleLabel}
          >
            <RoleIcon className="h-3.5 w-3.5 stroke-[2.25]" />
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="bottom"
        align="end"
        sideOffset={8}
        className="w-48 rounded-lg border p-1"
        style={{
          background: C.surface,
          borderColor: C.border,
          color: C.ink,
          boxShadow: C.tooltipShadow,
        }}
      >
        <div
          className="px-2.5 py-2"
        >
          <p
            className="truncate text-sm font-medium capitalize"
            style={{ color: C.ink }}
          >
            {username}
          </p>
          <p className="truncate text-[11px]" style={{ color: C.inkSubtle }}>
            {roleLabel}
          </p>
        </div>
        <form action={signOutAction}>
          <DropdownMenuItem asChild>
            <button
              type="submit"
              className="flex w-full cursor-pointer items-center rounded-md border-t px-2.5 py-2 text-sm text-[var(--menu-idle)] transition-colors hover:bg-[var(--menu-hover-bg)] hover:text-[var(--menu-hover)] focus:bg-[var(--menu-hover-bg)] focus:text-[var(--menu-hover)]"
              style={
                {
                  "--menu-idle": C.inkMuted,
                  "--menu-hover": C.neg,
                  "--menu-hover-bg": C.sunken,
                  borderColor: C.border,
                } as React.CSSProperties
              }
            >
              <LogOut className="mr-2 h-4 w-4" />
              <span>Sign out</span>
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
