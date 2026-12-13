"use client"

import { useMemo, useState } from "react"
import { Check, ChevronDown, Search } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { FacebookPageIcon } from "@/components/design/facebook-page-icon"
import { Field } from "@/components/design/surface"
import { useC } from "@/lib/design/palette"

export type FacebookPageOption = {
  id: string
  name: string
}

export function FacebookPageSelector({
  pages,
  value,
  onChange,
}: {
  pages: FacebookPageOption[]
  value: string
  onChange: (pageId: string) => void
}) {
  const C = useC()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")

  const selected = pages.find((page) => page.id === value) ?? null

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return pages
    return pages.filter((page) => page.name.toLowerCase().includes(q))
  }, [pages, query])

  return (
    <Field label="Facebook page" required>
      {pages.length === 0 ? (
        <div
          className="rounded-lg border px-4 py-3 text-center text-sm"
          style={{
            background: C.sunken,
            borderColor: C.border,
            color: C.inkSubtle,
          }}
        >
          No accessible active pages found.
        </div>
      ) : (
        <Popover
          open={open}
          onOpenChange={(next) => {
            setOpen(next)
            if (!next) setQuery("")
          }}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              id="page"
              role="combobox"
              aria-expanded={open}
              className="flex h-10 w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
              style={{
                background: C.surface,
                borderColor: C.border,
                color: selected ? C.ink : C.inkSubtle,
              }}
            >
              {selected ? (
                <span className="flex min-w-0 items-center gap-2">
                  <FacebookPageIcon size="sm" />
                  <span className="truncate">{selected.name}</span>
                </span>
              ) : (
                <span>Choose a Facebook page</span>
              )}
              <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            sideOffset={6}
            className="p-1.5"
            style={{
              width: "var(--radix-popover-trigger-width)",
              background: C.surface,
              borderColor: C.border,
              color: C.ink,
              boxShadow: C.tooltipShadow,
            }}
          >
            <div className="relative">
              <Search
                className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                style={{ color: C.inkSubtle }}
              />
              <input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search pages…"
                className="h-9 w-full rounded-lg border bg-transparent pl-8 pr-3 text-sm outline-none"
                style={{ background: C.sunken, borderColor: C.border, color: C.ink }}
              />
            </div>

            <div className="mt-1.5 max-h-64 overflow-y-auto">
              {filtered.length === 0 ? (
                <p
                  className="px-2 py-6 text-center text-xs"
                  style={{ color: C.inkMuted }}
                >
                  No pages found.
                </p>
              ) : (
                <div className="space-y-0.5">
                  {filtered.map((page) => {
                    const isSelected = page.id === value
                    return (
                      <button
                        key={page.id}
                        type="button"
                        onClick={() => {
                          onChange(page.id)
                          setOpen(false)
                          setQuery("")
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--row-hover)]"
                        style={
                          {
                            "--row-hover": C.sunken,
                            background: isSelected ? C.sunken : "transparent",
                            color: C.ink,
                          } as React.CSSProperties
                        }
                      >
                        <FacebookPageIcon size="sm" />
                        <span className="min-w-0 flex-1 truncate">{page.name}</span>
                        {isSelected && (
                          <Check className="h-4 w-4 shrink-0" style={{ color: C.ink }} />
                        )}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </PopoverContent>
        </Popover>
      )}
    </Field>
  )
}
