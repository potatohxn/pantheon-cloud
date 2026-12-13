"use client"

import { useMemo, useState } from "react"
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react"
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isAfter,
  isBefore,
  isSameDay,
  isSameMonth,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { NUM, useC } from "@/lib/design/palette"

// Pure-date picker — operates on local calendar dates (no TZ math).
// The caller is responsible for interpreting the emitted Date objects as
// Dhaka-local calendar days (since the dashboard is single-region).

type Props = {
  from?: Date | null
  to?: Date | null
  /** Called once the user clicks Apply with a complete range. */
  onApply: (from: Date, to: Date) => void
  /** Optional override for the resting label. */
  placeholder?: string
  /** Disable selection of any date after today. */
  disableFuture?: boolean
}

export function DateRangePicker({
  from,
  to,
  onApply,
  placeholder = "Pick date range",
  disableFuture = true,
}: Props) {
  const C = useC()
  const [open, setOpen] = useState(false)

  // Local draft state — only committed on Apply.
  const [draftFrom, setDraftFrom] = useState<Date | null>(from ?? null)
  const [draftTo, setDraftTo] = useState<Date | null>(to ?? null)
  const [hovered, setHovered] = useState<Date | null>(null)
  const [viewMonth, setViewMonth] = useState<Date>(
    from ?? to ?? startOfMonth(new Date()),
  )

  // Re-sync draft when the popover re-opens with new external props.
  function handleOpenChange(next: boolean) {
    if (next) {
      setDraftFrom(from ?? null)
      setDraftTo(to ?? null)
      setHovered(null)
      setViewMonth(startOfMonth(from ?? to ?? new Date()))
    }
    setOpen(next)
  }

  function handleDayClick(d: Date) {
    if (!draftFrom || (draftFrom && draftTo)) {
      // Starting a fresh selection.
      setDraftFrom(d)
      setDraftTo(null)
      return
    }
    // Completing the selection — auto-swap if user clicked an earlier date.
    if (isBefore(d, draftFrom)) {
      setDraftTo(draftFrom)
      setDraftFrom(d)
    } else {
      setDraftTo(d)
    }
  }

  function handleApply() {
    if (!draftFrom || !draftTo) return
    onApply(draftFrom, draftTo)
    setOpen(false)
  }

  function handleReset() {
    setDraftFrom(null)
    setDraftTo(null)
    setHovered(null)
  }

  const label = useMemo(() => {
    if (!from || !to) return placeholder
    if (isSameDay(from, to)) return format(from, "MMM d, yyyy")
    if (from.getFullYear() === to.getFullYear()) {
      return `${format(from, "MMM d")} – ${format(to, "MMM d, yyyy")}`
    }
    return `${format(from, "MMM d, yyyy")} – ${format(to, "MMM d, yyyy")}`
  }, [from, to, placeholder])

  const isSelected = Boolean(from && to)
  const canApply = Boolean(draftFrom && draftTo)
  const today = startOfDay(new Date())

  // Build the 6-week grid for the current view month.
  const gridDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(viewMonth), { weekStartsOn: 0 })
    const end = endOfWeek(endOfMonth(viewMonth), { weekStartsOn: 0 })
    return eachDayOfInterval({ start, end })
  }, [viewMonth])

  // Range that should be visually highlighted as "in-range".
  const rangeBounds = useMemo<{ a: Date; b: Date } | null>(() => {
    if (draftFrom && draftTo) return { a: draftFrom, b: draftTo }
    if (draftFrom && hovered) {
      return isBefore(hovered, draftFrom)
        ? { a: hovered, b: draftFrom }
        : { a: draftFrom, b: hovered }
    }
    return null
  }, [draftFrom, draftTo, hovered])

  function inRange(d: Date) {
    if (!rangeBounds) return false
    return !isBefore(d, rangeBounds.a) && !isAfter(d, rangeBounds.b)
  }

  function isEndpoint(d: Date) {
    if (rangeBounds) {
      return isSameDay(d, rangeBounds.a) || isSameDay(d, rangeBounds.b)
    }
    return Boolean(draftFrom && isSameDay(d, draftFrom))
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
          style={
            isSelected
              ? {
                  // selected: dark pressed chip so it visibly outranks the preset pills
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
          <CalendarDays className="h-3.5 w-3.5" />
          <span className={isSelected ? NUM : ""}>{label}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-auto p-3"
        style={{
          background: C.surface,
          borderColor: C.border,
          color: C.ink,
        }}
      >
        {/* Month header */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setViewMonth((m) => subMonths(m, 1))}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors"
            style={{ color: C.inkMuted }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = C.sunken
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "transparent"
            }}
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <p className="text-sm font-semibold" style={{ color: C.ink }}>
            {format(viewMonth, "MMMM yyyy")}
          </p>
          <button
            type="button"
            onClick={() => setViewMonth((m) => addMonths(m, 1))}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors"
            style={{ color: C.inkMuted }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = C.sunken
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "transparent"
            }}
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Weekday header */}
        <div className="grid grid-cols-7 gap-1">
          {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
            <div
              key={d}
              className="flex h-7 items-center justify-center text-[10px] font-medium uppercase tracking-wide"
              style={{ color: C.inkSubtle }}
            >
              {d}
            </div>
          ))}
        </div>

        {/* Day grid */}
        <div className="grid grid-cols-7 gap-1">
          {gridDays.map((d) => {
            const outside = !isSameMonth(d, viewMonth)
            const future = disableFuture && isAfter(d, today)
            const disabled = outside || future
            const endpoint = isEndpoint(d)
            const within = inRange(d) && !endpoint
            const todayHere = isSameDay(d, today)

            const cellStyle: React.CSSProperties = endpoint
              ? {
                  background: C.elevated,
                  color: C.elevatedInk,
                  boxShadow: C.activeShadow,
                }
              : within
                ? {
                    background: C.sunken,
                    color: C.ink,
                  }
                : {
                    color: disabled ? C.inkSubtle : C.ink,
                    opacity: outside ? 0.4 : future ? 0.35 : 1,
                  }

            if (todayHere && !endpoint && !within) {
              cellStyle.boxShadow = `inset 0 0 0 1px ${C.borderStrong}`
            }

            return (
              <button
                key={d.toISOString()}
                type="button"
                disabled={disabled}
                onClick={() => !disabled && handleDayClick(d)}
                onMouseEnter={() => !disabled && setHovered(d)}
                onMouseLeave={() => setHovered(null)}
                className={`h-8 w-8 rounded-md text-xs ${NUM} transition-colors disabled:cursor-not-allowed`}
                style={cellStyle}
                onMouseOver={(e) => {
                  if (disabled || endpoint || within) return
                  e.currentTarget.style.background = C.sunken
                }}
                onMouseOut={(e) => {
                  if (disabled || endpoint || within) return
                  e.currentTarget.style.background = "transparent"
                }}
              >
                {format(d, "d")}
              </button>
            )
          })}
        </div>

        {/* Range readout */}
        <div
          className="mt-3 grid grid-cols-2 gap-2 rounded-lg border p-2"
          style={{ background: C.sunken, borderColor: C.border }}
        >
          <RangeReadout
            label="From"
            value={draftFrom ? format(draftFrom, "MMM d, yyyy") : "—"}
          />
          <RangeReadout
            label="To"
            value={draftTo ? format(draftTo, "MMM d, yyyy") : "—"}
          />
        </div>

        {/* Footer — Reset + Apply share the silver-chip treatment and span
            equal width. */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleReset}
            disabled={!draftFrom && !draftTo}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
            style={{
              background: C.elevated,
              color: C.elevatedInk,
              boxShadow: C.activeShadow,
            }}
          >
            Reset
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={!canApply}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
            style={{
              background: C.elevated,
              color: C.elevatedInk,
              boxShadow: C.activeShadow,
            }}
          >
            Apply
          </button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

function RangeReadout({ label, value }: { label: string; value: string }) {
  const C = useC()
  return (
    <div>
      <p
        className="text-[10px] font-medium uppercase tracking-wide"
        style={{ color: C.inkSubtle }}
      >
        {label}
      </p>
      <p className={`mt-0.5 text-xs ${NUM}`} style={{ color: C.ink }}>
        {value}
      </p>
    </div>
  )
}
