"use client"

import { useMemo, useState } from "react"
import { Check, ChevronDown } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useC } from "@/lib/design/palette"

type Option = { id: string; name: string }

type Props = {
  icon: React.ComponentType<{ className?: string }>
  emptyLabel: string
  options: Option[]
  selected: string[]
  onChange: (selected: string[]) => void
}

export function MultiSelectFilter({
  icon: Icon,
  emptyLabel,
  options,
  selected,
  onChange,
}: Props) {
  const C = useC()
  const [query, setQuery] = useState("")
  const filtered = useMemo(
    () =>
      options.filter((o) =>
        o.name.toLowerCase().includes(query.trim().toLowerCase()),
      ),
    [options, query],
  )

  const allSelected = selected.length === options.length && options.length > 0
  const label =
    selected.length === 0
      ? emptyLabel
      : selected.length === options.length
        ? `All ${emptyLabel.replace(/^All\s+/, "")}`
        : `${selected.length} selected`

  function toggle(id: string) {
    if (selected.includes(id)) {
      onChange(selected.filter((s) => s !== id))
    } else {
      onChange([...selected, id])
    }
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex w-full min-w-0 items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors sm:min-w-[220px]"
          style={{
            background: C.surface,
            borderColor: C.border,
            color: C.ink,
          }}
        >
          <Icon className="h-4 w-4" />
          <span className="flex-1 truncate text-left" style={{ color: selected.length === 0 ? C.inkMuted : C.ink }}>
            {label}
          </span>
          <ChevronDown className="h-4 w-4" style={{ color: C.inkSubtle }} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[min(18rem,calc(100vw-2rem))] p-3"
        style={{
          background: C.surface,
          borderColor: C.border,
          color: C.ink,
        }}
      >
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${emptyLabel.replace(/^All\s+/, "").toLowerCase()}…`}
          className="w-full rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-1"
          style={{
            background: C.sunken,
            borderColor: C.border,
            color: C.ink,
          }}
        />
        <div className="mt-2 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => onChange(allSelected ? [] : options.map((o) => o.id))}
            className="font-medium transition-colors hover:underline"
            style={{ color: C.ink }}
          >
            {allSelected ? "Clear all" : "Select all"}
          </button>
          <button
            type="button"
            onClick={() => onChange([])}
            className="font-medium transition-colors hover:underline"
            style={{ color: C.inkMuted }}
          >
            Reset
          </button>
        </div>
        <ul className="-mx-1 mt-2 max-h-64 overflow-y-auto">
          {filtered.length === 0 ? (
            <li
              className="py-3 text-center text-xs"
              style={{ color: C.inkSubtle }}
            >
              No matches.
            </li>
          ) : (
            filtered.map((o) => {
              const isSelected = selected.includes(o.id)
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    onClick={() => toggle(o.id)}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm transition-colors"
                    style={{ color: C.ink }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = C.sunken
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = "transparent"
                    }}
                  >
                    <div
                      className="flex h-4 w-4 items-center justify-center rounded border"
                      style={{
                        background: isSelected ? C.ink : C.surface,
                        borderColor: isSelected ? C.ink : C.borderStrong,
                      }}
                    >
                      {isSelected && (
                        <Check className="h-3 w-3" style={{ color: C.page }} />
                      )}
                    </div>
                    <span className="truncate">{o.name}</span>
                  </button>
                </li>
              )
            })
          )}
        </ul>
        <p
          className="mt-2 border-t pt-2 text-xs tabular-nums"
          style={{ borderColor: C.border, color: C.inkSubtle }}
        >
          {selected.length} of {options.length} selected
        </p>
      </PopoverContent>
    </Popover>
  )
}
