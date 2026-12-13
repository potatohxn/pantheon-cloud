"use client"

import Link from "next/link"
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Clock,
  CreditCard,
  LayoutDashboard,
  Settings,
  Shield,
  Megaphone,
  UserPlus,
} from "lucide-react"
import { useC } from "@/lib/design/palette"

type IconType = React.ComponentType<{ className?: string }>

type Tile = {
  href: string
  title: string
  subtitle: string
  icon: IconType
}

const baseRows: Tile[][] = [
  [
    {
      href: "/transactions",
      title: "Transactions",
      subtitle: "View all transactions",
      icon: CreditCard,
    },
    {
      href: "/transactions/deposit/add",
      title: "Add Deposit",
      subtitle: "Record a new player deposit",
      icon: ArrowDownToLine,
    },
    {
      href: "/transactions/redeem/add",
      title: "Add Redeem",
      subtitle: "Process a withdrawal request",
      icon: UserPlus,
    },
  ],
  [
    {
      href: "/redeems/pending",
      title: "Pending Redeems",
      subtitle: "Review pending withdrawals",
      icon: Clock,
    },
    {
      href: "/redeems/approved",
      title: "Ready To Pay Redeems",
      subtitle: "Approved withdrawals ready to pay",
      icon: Settings,
    },
    {
      href: "/redeems/completed",
      title: "Completed Redeems",
      subtitle: "View all withdrawal history",
      icon: ArrowUpFromLine,
    },
  ],
]

const ADD_PLAYER_TILE: Tile = {
  href: "/playerbase/add",
  title: "Add New Player",
  subtitle: "Create a new player account",
  icon: UserPlus,
}

const MARKETING_TILE: Tile = {
  href: "/marketing",
  title: "Marketing",
  subtitle: "Manage outreach pages",
  icon: Megaphone,
}

const WHITELIST_TILE: Tile = {
  href: "/whitelist",
  title: "Manage Whitelist",
  subtitle: "Assign pages to agents",
  icon: Shield,
}

export function DashboardTiles({
  username,
  canManageWhitelist,
}: {
  username: string
  canManageWhitelist: boolean
}) {
  const C = useC()

  // The whitelist tile only appears for users who can manage it — for everyone
  // else the link would just redirect back to the dashboard.
  const rows: Tile[][] = [
    ...baseRows,
    canManageWhitelist
      ? [ADD_PLAYER_TILE, WHITELIST_TILE, MARKETING_TILE]
      : [ADD_PLAYER_TILE, MARKETING_TILE],
  ]

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="space-y-2 text-center">
        <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
          <div
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border"
            style={{
              background: C.elevated,
              borderColor: C.border,
              color: C.elevatedInk,
              boxShadow: C.activeShadow,
            }}
          >
            <LayoutDashboard className="h-5 w-5" />
          </div>
          <h1 className="text-balance text-2xl font-semibold tracking-tight sm:text-3xl" style={{ color: C.ink }}>
            Welcome back, {username}
          </h1>
        </div>
        <p className="text-sm" style={{ color: C.inkMuted }}>
          Your Operations Dashboard
        </p>
      </div>

      {rows.map((row, rowIndex) => (
        <div key={rowIndex} className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {row.map(({ href, title, subtitle, icon: Icon }) => (
            <Link
              key={`${rowIndex}-${title}`}
              href={href}
              className="rounded-xl border p-5 text-left transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0"
              style={{
                background: C.surface,
                borderColor: C.border,
              }}
            >
              <div className="mb-3 flex items-start justify-between">
                <div
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border"
                  style={{
                    background: C.sunken,
                    borderColor: C.border,
                    color: C.ink,
                  }}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <h2 className="mb-1 text-sm font-semibold" style={{ color: C.ink }}>
                {title}
              </h2>
              <p className="text-xs" style={{ color: C.inkMuted }}>
                {subtitle}
              </p>
            </Link>
          ))}
        </div>
      ))}
    </div>
  )
}
