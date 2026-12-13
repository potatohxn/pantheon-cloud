"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { Search, ShieldCheck, ShieldOff } from "lucide-react"
import { PlayerSearchInput } from "@/components/player-search-input"
import { useC } from "@/lib/design/palette"

// Global "command palette" player search. Lives in the dashboard header, so the
// trigger and modal are mounted on every page. Opens on click or ⌘K / Ctrl+K,
// dims + blurs the page behind it, and animates in from the top.
export function PlayerSearchCommand({
  isExecutive = false,
}: {
  isExecutive?: boolean
}) {
  const C = useC()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  // Whitelist scoping. Selected (default) = search only the user's whitelisted
  // pages. Toggled off ("cancelled") = ignore the whitelist, search all pages.
  // Executives are never given the choice — they are always whitelist-scoped (the
  // server enforces this too), so the toggle is hidden for them.
  const [respectWhitelist, setRespectWhitelist] = useState(true)
  const whitelistOnly = isExecutive || respectWhitelist

  // ⌘K / Ctrl+K toggles the palette from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setOpen((prev) => !prev)
      }
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [])

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger asChild>
        <button
          type="button"
          aria-label="Search players"
          title="Search players (⌘K)"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors hover:brightness-110"
          style={{
            background: C.sunken,
            borderColor: C.borderStrong,
            color: C.ink,
          }}
        >
          <Search className="h-4 w-4" />
        </button>
      </DialogPrimitive.Trigger>

      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className="fixed left-1/2 top-[12vh] z-50 w-[min(640px,calc(100vw-2rem))] -translate-x-1/2 rounded-xl border p-4 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-top-4 data-[state=open]:slide-in-from-top-4"
          style={{
            background: C.surface,
            borderColor: C.border,
            color: C.ink,
            boxShadow: C.cardShadow,
          }}
        >
          <DialogPrimitive.Title className="sr-only">
            Search players
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Search by name, @username, or !gamingUsername. Press Escape to close.
          </DialogPrimitive.Description>

          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="text-xs font-medium" style={{ color: C.inkMuted }}>
              {whitelistOnly
                ? "Search Player Across Whitelisted Pages Only"
                : "Search Player Across All Pages"}
            </span>
            {!isExecutive && (
              <button
                type="button"
                onClick={() => setRespectWhitelist((prev) => !prev)}
                aria-pressed={respectWhitelist}
                title={
                  respectWhitelist
                    ? "Limited to your whitelisted pages. Click to search all pages."
                    : "Searching all pages. Click to limit to your whitelisted pages."
                }
                aria-label={
                  respectWhitelist
                    ? "Whitelisted pages only. Click to search all pages."
                    : "All pages. Click to limit to whitelisted pages."
                }
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors"
                style={
                  respectWhitelist
                    ? { background: C.ink, borderColor: C.ink, color: C.page }
                    : {
                        background: C.sunken,
                        borderColor: C.border,
                        color: C.inkSubtle,
                      }
                }
              >
                {respectWhitelist ? (
                  <ShieldCheck className="h-4 w-4" />
                ) : (
                  <ShieldOff className="h-4 w-4" />
                )}
              </button>
            )}
          </div>

          <PlayerSearchInput
            scopeAllPages={!whitelistOnly}
            resultLayout="command"
            clearOnSelect={false}
            placeholder='Search by name, "@username", or "!gamingUsername"'
            onSelect={(result) => {
              setOpen(false)
              router.push(`/playerbase/${result.playerId}`)
            }}
          />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
