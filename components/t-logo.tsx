"use client"

import { useC } from "@/lib/design/palette"

type TLogoProps = {
  size?: number
  className?: string
}

// Square "T" mark for Pantheon. Monochrome: ink-on-page filled chip with the
// signature silver bevel. Reads as a premium hardware key, not a marketing
// gradient. Pairs with the new sidebar.
export function TLogo({ size = 32, className = "" }: TLogoProps) {
  const C = useC()
  return (
    <div
      className={`flex items-center justify-center rounded-lg font-semibold tracking-tight ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.55,
        background: C.ink,
        color: C.page,
        boxShadow: C.activeShadow,
      }}
    >
      T
    </div>
  )
}
