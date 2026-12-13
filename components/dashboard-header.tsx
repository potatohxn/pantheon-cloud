"use client"

import Link from "next/link"
import {
  BanknoteArrowDown,
  BanknoteArrowUp,
  ListPlus,
  Menu,
  UserRoundPlus,
} from "lucide-react"
import { toggleMobileNav } from "@/components/dashboard-chrome"
import { useC } from "@/lib/design/palette"
import { PlayerSearchCommand } from "@/components/player-search-command"
import { isExecutive } from "@/lib/permission-types"
import { UserMenu } from "@/components/user-menu"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

// Monochrome top-bar that sits inside the dashboard layout's SidebarInset.
// Consumes the palette via useC() — the chrome is themed by
// <DashboardThemeProvider> two levels up.
export function DashboardHeader({
  username,
  role,
}: {
  username: string
  role: string
}) {
  const C = useC()

  return (
    <header
      className="relative z-20 flex h-11 shrink-0 items-center gap-2 border-b px-3 transition-colors sm:px-4"
      style={{ background: C.surface, borderColor: C.border, color: C.ink }}
    >
      <DashboardNavToggle />
      <div className="ml-auto flex items-center gap-2">
        <PlayerSearchCommand isExecutive={isExecutive(role)} />
        <QuickActionsMenu />
        <UserMenu username={username} role={role} />
      </div>
    </header>
  )
}

function DashboardNavToggle() {
  const C = useC()

  return (
    <button
      type="button"
      aria-label="Open navigation"
      title="Open navigation"
      onClick={toggleMobileNav}
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors hover:brightness-110 md:hidden"
      style={{
        background: C.sunken,
        borderColor: C.borderStrong,
        color: C.ink,
      }}
    >
      <Menu className="h-4 w-4" />
    </button>
  )
}

function QuickActionsMenu() {
  const C = useC()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Quick actions"
          title="Quick actions"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors hover:brightness-110"
          style={{
            background: C.sunken,
            borderColor: C.borderStrong,
            color: C.ink,
          }}
        >
          <ListPlus className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="bottom"
        align="end"
        sideOffset={8}
        className="w-44 rounded-lg border p-1"
        style={{
          background: C.surface,
          borderColor: C.border,
          color: C.ink,
          boxShadow: C.tooltipShadow,
        }}
      >
        <QuickActionItem href="/playerbase/add" label="New Player">
          <UserRoundPlus className="h-4 w-4" />
        </QuickActionItem>
        <QuickActionItem href="/deposits/new" label="New Deposit">
          <BanknoteArrowDown className="h-4 w-4" />
        </QuickActionItem>
        <QuickActionItem href="/redeems/new" label="New Redeem">
          <BanknoteArrowUp className="h-4 w-4" />
        </QuickActionItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function QuickActionItem({
  href,
  label,
  children,
}: {
  href: string
  label: string
  children: React.ReactNode
}) {
  const C = useC()

  return (
    <DropdownMenuItem asChild>
      <Link
        href={href}
        className="flex cursor-pointer items-center rounded-md px-2.5 py-2 text-sm text-[var(--menu-idle)] transition-colors hover:bg-[var(--menu-hover-bg)] hover:text-[var(--menu-hover)] focus:bg-[var(--menu-hover-bg)] focus:text-[var(--menu-hover)]"
        style={
          {
            "--menu-idle": C.inkMuted,
            "--menu-hover": C.ink,
            "--menu-hover-bg": C.sunken,
          } as React.CSSProperties
        }
      >
        {children}
        <span>{label}</span>
      </Link>
    </DropdownMenuItem>
  )
}
