"use client"

import { useEffect } from "react"
import {
  DARK,
  PaletteContext,
  paletteVarsFor,
  shadcnVarsFor,
} from "@/lib/design/palette"

// Shared dashboard theme surface.
//
// Dark mode is the only supported mode. Apply the dark shadcn HSL variables on
// <html> so Radix portals + shadcn primitives match the dashboard palette
// app-wide without per-page work.
//
// Wraps its tree in PaletteContext so any descendant (sidebar, header, page
// content) can call useC() to read the active palette.

export function DashboardThemeProvider({
  children,
}: {
  children: React.ReactNode
}) {
  useEffect(() => {
    const root = document.documentElement
    const vars = {
      ...shadcnVarsFor("dark"),
      ...paletteVarsFor("dark"),
    }
    Object.entries(vars).forEach(([k, v]) => {
      root.style.setProperty(k, v)
    })
  }, [])

  return <PaletteContext.Provider value={DARK}>{children}</PaletteContext.Provider>
}
