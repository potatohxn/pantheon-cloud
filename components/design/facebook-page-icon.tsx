"use client"

import { useC } from "@/lib/design/palette"

// Brand chip for a Facebook page. Unlike <WalletIcon>, there is no registry —
// every Facebook page renders with the same Facebook blue + Facebook "f" mark.
// The page's *name* is rendered separately as text by the caller.
//
// Same rounded-square treatment as <WalletIcon> so the two read as a single
// visual family of brand chips across the app. The glyph is an inline SVG of
// the canonical Facebook "f" rather than a Lucide brand icon — Lucide 1.x
// dropped brand marks.

type Size = "xs" | "sm" | "md" | "lg" | "xl"

const SIZES: Record<
  Size,
  { box: string; icon: string; radius: string }
> = {
  xs: { box: "h-4 w-4", icon: "h-2.5 w-2.5", radius: "rounded-[3px]" },
  sm: { box: "h-5 w-5", icon: "h-3 w-3", radius: "rounded-[4px]" },
  md: { box: "h-8 w-8", icon: "h-4 w-4", radius: "rounded-md" },
  lg: { box: "h-10 w-10", icon: "h-5 w-5", radius: "rounded-lg" },
  xl: { box: "h-14 w-14", icon: "h-7 w-7", radius: "rounded-lg" },
}

const FACEBOOK_BG = "linear-gradient(180deg, #1877F2 0%, #0d5dbf 100%)"

export function FacebookPageIcon({
  size = "md",
  className,
}: {
  size?: Size
  className?: string
}) {
  const C = useC()
  const { box, icon, radius } = SIZES[size]
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${radius} ${box} ${className ?? ""}`}
      style={{
        background: FACEBOOK_BG,
        color: "#ffffff",
        boxShadow: C.activeShadow,
      }}
      title="Facebook page"
      aria-label="Facebook page"
    >
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className={icon}
        aria-hidden="true"
      >
        <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
      </svg>
    </span>
  )
}
