"use client"

import { NUM, useC } from "@/lib/design/palette"
import {
  getInitials,
  resolveWalletBrand,
} from "@/lib/design/wallet-icons"

type Size = "xs" | "sm" | "md" | "lg" | "xl"

// Brand chip is a rounded square (app-icon style), not a circle. Silver chips
// and status dots remain circular.
const SIZES: Record<Size, { box: string; text: string; radius: string }> = {
  xs: { box: "h-4 w-4", text: "text-[8px]", radius: "rounded-[3px]" },
  sm: { box: "h-5 w-5", text: "text-[9px]", radius: "rounded-[4px]" },
  md: { box: "h-8 w-8", text: "text-xs", radius: "rounded-md" },
  lg: { box: "h-10 w-10", text: "text-sm", radius: "rounded-lg" },
  xl: { box: "h-14 w-14", text: "text-base", radius: "rounded-lg" },
}

// Canonical wallet identity chip. Renders a brand-coloured pill when the name
// (or its parent service) matches the registry in `lib/design/wallet-icons.ts`,
// and falls back to the silver-chip initials treatment otherwise. The chip
// inherits the standard `activeShadow` lift so it sits visually consistent with
// every other circular chip in the app.
//
// Use this component anywhere a wallet/payment-platform is rendered as an icon.
export function WalletIcon({
  name,
  parentName,
  size = "md",
  className,
}: {
  name: string
  parentName?: string | null
  size?: Size
  className?: string
}) {
  const C = useC()
  const brand = resolveWalletBrand(name, parentName)
  const { box, text, radius } = SIZES[size]
  const initials = getInitials(name)

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${radius} ${box} ${text} ${NUM} ${className ?? ""}`}
      style={
        brand
          ? {
              background: brand.background,
              color: brand.ink,
              boxShadow: C.activeShadow,
            }
          : {
              background: C.elevated,
              color: C.elevatedInk,
              boxShadow: C.activeShadow,
            }
      }
      title={brand?.label ?? name}
      aria-label={brand?.label ?? name}
    >
      {brand?.glyph ?? initials}
    </span>
  )
}
