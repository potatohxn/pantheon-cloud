"use client"

import { useC } from "@/lib/design/palette"

// Applies the active palette to the dashboard content area inside SidebarInset.
// Lives just outside <DashboardHeader> so the header, content, and any
// portal-mounted surfaces all read the same C.page / C.ink.
export function DashboardSurface({ children }: { children: React.ReactNode }) {
  const C = useC()
  return (
    <div
      className="flex min-h-svh min-w-0 flex-col overflow-x-hidden transition-colors"
      style={{ background: C.page, color: C.ink }}
    >
      {children}
    </div>
  )
}
