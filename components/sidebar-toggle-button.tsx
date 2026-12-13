"use client"

import { PanelLeft } from "lucide-react"
import { useSidebar } from "@/components/ui/sidebar"
import { useC } from "@/lib/design/palette"

// Ghost-style icon button. Hairline border, palette-aware. Replaces the
// previous purple-gradient hex button.
export function SidebarToggleButton() {
  const { toggleSidebar } = useSidebar()
  const C = useC()

  return (
    <button
      type="button"
      onClick={toggleSidebar}
      data-sidebar="trigger"
      aria-label="Toggle sidebar"
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors"
      style={{ background: C.surface, borderColor: C.border, color: C.inkMuted }}
    >
      <PanelLeft className="h-4 w-4" />
    </button>
  )
}

export function SidebarReopenButton() {
  const { open, openMobile, isMobile, toggleSidebar } = useSidebar()
  const C = useC()
  const isClosed = isMobile ? !openMobile : !open

  if (!isClosed) return null

  return (
    <button
      type="button"
      onClick={toggleSidebar}
      aria-label="Open sidebar"
      className="inline-flex h-9 w-7 items-center justify-center transition-colors"
      style={{
        color: C.inkMuted,
      }}
    >
      <PanelLeft className="h-4 w-4" />
    </button>
  )
}
