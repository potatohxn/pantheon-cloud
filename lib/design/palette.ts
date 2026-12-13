"use client"

import { createContext, useContext } from "react"

// Single source of truth for the monochrome theme.

export type ThemeMode = "light" | "dark"

export type Palette = {
  ink: string
  inkMuted: string
  inkSubtle: string
  surface: string
  page: string
  sunken: string
  // Background for selected/active items — must visibly outrank `sunken`.
  // May hold a gradient string for silver-sheen treatment.
  elevated: string
  elevatedInk: string
  border: string
  borderStrong: string
  pos: string
  neg: string
  chartDeposit: string
  chartRedeem: string
  chartNet: string
  tooltipShadow: string
  cursorFill: string
  // Inset highlight + ring + drop. Gives the "silver chip" lift used on
  // selected pills, active tabs, and the SilverButton at-rest state.
  activeShadow: string
  // Soft drop shadow for small dense cards (transaction cards) — combined
  // with `borderStrong` to make the edge clearly readable against `page`
  // without going beyond a 1px hairline border.
  cardShadow: string
}

export const LIGHT: Palette = {
  ink: "#1c1917",
  inkMuted: "#57534e",
  inkSubtle: "#a8a29e",
  surface: "#ffffff",
  page: "#fafaf9",
  sunken: "#f5f5f4",
  elevated:
    "linear-gradient(180deg, #ffffff 0%, #fbfaf8 22%, #fbfaf8 100%)",
  elevatedInk: "#1c1917",
  border: "#e7e5e4",
  borderStrong: "#d6d3d1",
  pos: "#15803d",
  neg: "#b91c1c",
  chartDeposit: "#1c1917",
  chartRedeem: "#a8a29e",
  chartNet: "#44403c",
  tooltipShadow: "0 4px 12px rgba(28,25,23,0.08)",
  cursorFill: "rgba(28,25,23,0.04)",
  activeShadow:
    "inset 0 -1px 0 rgba(28,25,23,0.05), 0 0 0 1px rgba(28,25,23,0.1), 0 1px 3px rgba(28,25,23,0.1)",
  cardShadow: "0 1px 2px rgba(28,25,23,0.04), 0 1px 3px rgba(28,25,23,0.03)",
}

export const DARK: Palette = {
  ink: "#f5f5f4",
  inkMuted: "#a8a29e",
  inkSubtle: "#78716c",
  surface: "#1f1f1d",
  page: "#171716",
  sunken: "#262624",
  elevated:
    "linear-gradient(180deg, #5c5c5a 0%, #4a4a47 22%, #464643 100%)",
  elevatedInk: "#ffffff",
  border: "#2e2e2c",
  borderStrong: "#3f3f3c",
  pos: "#4ade80",
  neg: "#f87171",
  chartDeposit: "#fafaf9",
  chartRedeem: "#57534e",
  chartNet: "#d6d3d1",
  tooltipShadow: "0 4px 16px rgba(0,0,0,0.4)",
  cursorFill: "rgba(245,245,244,0.04)",
  activeShadow:
    "inset 0 1px 0 rgba(255,255,255,0.18), inset 0 -1px 0 rgba(0,0,0,0.35), 0 0 0 1px rgba(255,255,255,0.1), 0 2px 4px rgba(0,0,0,0.5)",
  cardShadow: "0 1px 2px rgba(0,0,0,0.3), 0 1px 3px rgba(0,0,0,0.2)",
}

export const PaletteContext = createContext<Palette>(DARK)
export const useC = () => useContext(PaletteContext)

// Numbers: body font (Poppins) + tabular-nums for column alignment.
// Never use font-mono — the system mono fallback is ugly.
export const NUM = "font-semibold tabular-nums"

// HSL strings (no hsl() wrapper) for shadcn CSS variable overrides.
// Apply via inline style on the DesignSurface root so shadcn primitives
// (Input, Select, Textarea, Button, Popover, Badge) adopt the new theme
// without modification.
export function shadcnVarsFor(mode: ThemeMode): Record<string, string> {
  if (mode === "light") {
    return {
      "--background": "0 0% 100%",
      "--foreground": "20 14% 9%",
      "--card": "0 0% 100%",
      "--card-foreground": "20 14% 9%",
      "--popover": "0 0% 100%",
      "--popover-foreground": "20 14% 9%",
      "--primary": "20 14% 9%",
      "--primary-foreground": "60 9% 98%",
      "--secondary": "60 5% 96%",
      "--secondary-foreground": "20 14% 9%",
      "--muted": "60 5% 96%",
      "--muted-foreground": "33 6% 32%",
      "--accent": "60 5% 96%",
      "--accent-foreground": "20 14% 9%",
      "--destructive": "0 74% 42%",
      "--destructive-foreground": "0 0% 98%",
      "--border": "20 6% 90%",
      "--input": "20 6% 90%",
      "--ring": "20 14% 9%",
    }
  }
  return {
    "--background": "60 5% 12%",
    "--foreground": "60 5% 96%",
    "--card": "60 5% 12%",
    "--card-foreground": "60 5% 96%",
    "--popover": "60 5% 12%",
    "--popover-foreground": "60 5% 96%",
    "--primary": "60 5% 96%",
    "--primary-foreground": "60 3% 9%",
    "--secondary": "60 4% 15%",
    "--secondary-foreground": "60 5% 96%",
    "--muted": "60 4% 15%",
    "--muted-foreground": "30 6% 64%",
    "--accent": "60 4% 15%",
    "--accent-foreground": "60 5% 96%",
    "--destructive": "0 91% 71%",
    "--destructive-foreground": "0 0% 9%",
    "--border": "60 4% 18%",
    "--input": "60 4% 18%",
    "--ring": "60 5% 96%",
  }
}

// Plain CSS variables for global/portal UI that lives outside the dashboard
// provider tree (for example Sonner toasts mounted in the root layout).
export function paletteVarsFor(mode: ThemeMode): Record<string, string> {
  const C = mode === "light" ? LIGHT : DARK

  return {
    "--tp-ink": C.ink,
    "--tp-ink-muted": C.inkMuted,
    "--tp-ink-subtle": C.inkSubtle,
    "--tp-page": C.page,
    "--tp-surface": C.surface,
    "--tp-sunken": C.sunken,
    "--tp-elevated": C.elevated,
    "--tp-elevated-ink": C.elevatedInk,
    "--tp-border": C.border,
    "--tp-border-strong": C.borderStrong,
    "--tp-pos": C.pos,
    "--tp-neg": C.neg,
    "--tp-tooltip-shadow": C.tooltipShadow,
    "--tp-active-shadow": C.activeShadow,
    "--tp-card-shadow": C.cardShadow,
  }
}
