"use client"

import * as React from "react"
import { useC } from "@/lib/design/palette"

// `DesignSurface` wraps a dashboard page with the standard left-aligned title
// + subtitle + optional actions row, then renders children below.
//
// Theme state lives in <DashboardThemeProvider> at the dashboard layout level —
// this component no longer owns it.
export function DesignSurface({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string
  subtitle?: string
  /** Extra controls rendered on the right of the title row. */
  actions?: React.ReactNode
  children: React.ReactNode
}) {
  const C = useC()

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1
            className="text-2xl font-semibold tracking-tight"
            style={{ color: C.ink }}
          >
            {title}
          </h1>
          {subtitle && (
            <p className="text-sm" style={{ color: C.inkMuted }}>
              {subtitle}
            </p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// Primitives that pair with DesignSurface. All consume the palette via useC().
// ────────────────────────────────────────────────────────────────────────────

export function FlatCard({
  title,
  icon,
  children,
  className,
}: {
  title?: string
  icon?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  const C = useC()
  return (
    <div
      className={`min-w-0 rounded-xl border ${className ?? ""}`}
      style={{ background: C.surface, borderColor: C.border }}
    >
      {title && (
        <div
          className="flex flex-wrap items-center gap-2 border-b px-4 py-3"
          style={{ borderColor: C.border }}
        >
          {icon && <span style={{ color: C.inkMuted }}>{icon}</span>}
          <p className="text-sm font-semibold" style={{ color: C.ink }}>
            {title}
          </p>
        </div>
      )}
      <div className="p-4">{children}</div>
    </div>
  )
}

// The signature "silver chip" button. Two states:
//   resting → silver gradient + activeShadow (looks like a lifted chip)
//   pressed → dark fill + inset shadow (looks pushed in)
// Text is always C.elevatedInk (near-black in light, near-white in dark).
// There are no colored variants by design.
export const SilverButton = React.forwardRef<
  HTMLButtonElement,
  {
    pressed?: boolean
  } & React.ButtonHTMLAttributes<HTMLButtonElement>
>(function SilverButton(
  {
    pressed,
    className,
    children,
    ...rest
  },
  ref,
) {
  const C = useC()

  return (
    <button
      ref={ref}
      {...rest}
      className={`inline-flex min-h-9 max-w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-center text-xs font-medium leading-snug transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 sm:whitespace-nowrap ${className ?? ""}`}
      style={
        pressed
          ? {
              background: C.ink,
              color: C.page,
              boxShadow: `inset 0 1px 2px rgba(0,0,0,0.25), 0 0 0 1px ${C.borderStrong}`,
            }
          : {
              background: C.elevated,
              color: C.elevatedInk,
              boxShadow: C.activeShadow,
            }
      }
    >
      {children}
    </button>
  )
})

// A label-over-input wrapper. Hand it any shadcn primitive (or raw input)
// as the child — the field renders the label, optional hint, and error.
export function Field({
  label,
  hint,
  required,
  children,
}: {
  label: React.ReactNode
  hint?: React.ReactNode
  required?: boolean
  children: React.ReactNode
}) {
  const C = useC()
  return (
    <div className="space-y-1.5">
      <label
        className="block text-xs font-medium"
        style={{ color: C.inkMuted }}
      >
        {label}
        {required && (
          <span className="ml-0.5" style={{ color: C.neg }}>
            *
          </span>
        )}
      </label>
      {children}
      {hint && (
        <p className="text-[11px]" style={{ color: C.inkSubtle }}>
          {hint}
        </p>
      )}
    </div>
  )
}

// Small banner used for inline status (e.g. "game auto-selected", warnings).
export function Banner({
  tone = "info",
  icon,
  children,
}: {
  tone?: "info" | "pos" | "neg" | "warn"
  icon?: React.ReactNode
  children: React.ReactNode
}) {
  const C = useC()
  const toneColor =
    tone === "pos"
      ? C.pos
      : tone === "neg"
        ? C.neg
        : tone === "warn"
          ? "#b45309" // amber-700, used very sparingly
          : C.inkMuted
  return (
    <div
      className="flex items-start gap-2 rounded-lg border p-3 text-sm"
      style={{ background: C.sunken, borderColor: C.border, color: C.ink }}
    >
      {icon && <span style={{ color: toneColor }}>{icon}</span>}
      <span className="flex-1">{children}</span>
    </div>
  )
}
