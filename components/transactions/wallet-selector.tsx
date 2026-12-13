"use client"

import { useMemo, useState } from "react"
import { Check, ChevronDown, Search } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { WalletIcon } from "@/components/design/wallet-icon"
import { useC } from "@/lib/design/palette"

export type WalletOption = {
  id: string
  name: string
  address: string | null
  serviceName: string | null
}

export function WalletSelector({
  wallets,
  value,
  onChange,
  disabled = false,
  placeholder = "Choose an active wallet",
  searchPlaceholder = "Search wallets…",
  emptyLabel = "No active wallets for this service.",
  promptLabel = "Type to search wallets…",
  noMatchLabel = "No wallets found.",
}: {
  wallets: WalletOption[]
  value: string
  onChange: (walletId: string) => void
  disabled?: boolean
  placeholder?: string
  searchPlaceholder?: string
  emptyLabel?: string
  promptLabel?: string
  noMatchLabel?: string
}) {
  const C = useC()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")

  const selected = wallets.find((wallet) => wallet.id === value) ?? null

  const q = query.trim().toLowerCase()
  const filtered = useMemo(() => {
    if (!q) return []
    return wallets.filter(
      (wallet) =>
        wallet.name.toLowerCase().includes(q) ||
        (wallet.address?.toLowerCase().includes(q) ?? false),
    )
  }, [wallets, q])

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (disabled) return
        setOpen(next)
        if (!next) setQuery("")
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          id="wallet"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className="flex h-10 w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          style={{
            background: C.surface,
            borderColor: C.border,
            color: selected ? C.ink : C.inkSubtle,
          }}
        >
          {selected ? (
            <span className="flex min-w-0 items-center gap-2">
              <WalletIcon
                name={selected.name}
                parentName={selected.serviceName}
                size="sm"
              />
              <span className="truncate">{selected.name}</span>
            </span>
          ) : (
            <span>{placeholder}</span>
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
            placeholder={searchPlaceholder}
            className="h-9 w-full rounded-lg border bg-transparent pl-8 pr-3 text-sm outline-none"
            style={{ background: C.sunken, borderColor: C.border, color: C.ink }}
          />
        </div>

        <div className="mt-1.5 max-h-64 overflow-y-auto">
          {wallets.length === 0 ? (
            <p
              className="px-2 py-6 text-center text-xs"
              style={{ color: C.inkMuted }}
            >
              {emptyLabel}
            </p>
          ) : !q ? (
            <p
              className="px-2 py-6 text-center text-xs"
              style={{ color: C.inkMuted }}
            >
              {promptLabel}
            </p>
          ) : filtered.length === 0 ? (
            <p
              className="px-2 py-6 text-center text-xs"
              style={{ color: C.inkMuted }}
            >
              {noMatchLabel}
            </p>
          ) : (
            <div className="space-y-0.5">
              {filtered.map((wallet) => {
                const isSelected = wallet.id === value
                return (
                  <button
                    key={wallet.id}
                    type="button"
                    onClick={() => {
                      onChange(wallet.id)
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
                    <WalletIcon
                      name={wallet.name}
                      parentName={wallet.serviceName}
                      size="sm"
                    />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate">{wallet.name}</span>
                      {wallet.address && (
                        <span
                          className="truncate text-[10px]"
                          style={{ color: C.inkSubtle }}
                        >
                          {wallet.address}
                        </span>
                      )}
                    </span>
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
  )
}
