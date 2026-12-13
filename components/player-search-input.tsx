"use client"

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react"
import { Search, Loader2, AtSign, Gamepad2, User } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { FacebookPageIcon } from "@/components/design/facebook-page-icon"
import { searchPlayers, type PlayerSearchResult } from "@/lib/player-search"
import { useC } from "@/lib/design/palette"

type Props = {
  /** Restrict results to one FB page (used by deposit/redeem forms). */
  facebookPageId?: string
  /** Bypass whitelist scoping (admin/manager flows only). */
  scopeAllPages?: boolean
  /** Called when a result is clicked. */
  onSelect: (result: PlayerSearchResult) => void
  /** Optional placeholder override. */
  placeholder?: string
  /** Optional className for the outer wrapper. */
  className?: string
  /** Clear the input on select (default true). */
  clearOnSelect?: boolean
  /**
   * Result row style:
   * - "stacked"  — icon + two-line card (default, universal search).
   * - "inline"   — compact three-column row (deposit/redeem pickers).
   * - "command"  — single-line palette row (global header search).
   */
  resultLayout?: "stacked" | "inline" | "command"
}

export function PlayerSearchInput({
  facebookPageId,
  scopeAllPages,
  onSelect,
  placeholder = "Search players…",
  className,
  clearOnSelect = true,
  resultLayout = "stacked",
}: Props) {
  const C = useC()
  const inputId = useId()
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<PlayerSearchResult[]>([])
  const [open, setOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const wrapperRef = useRef<HTMLDivElement>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastQueryRef = useRef("")

  const runSearch = useCallback(
    (q: string) => {
      lastQueryRef.current = q
      startTransition(async () => {
        const data = await searchPlayers(q, { facebookPageId, scopeAllPages })
        // Only apply if this is still the latest query.
        if (lastQueryRef.current === q) {
          setResults(data)
          setOpen(true)
        }
      })
    },
    [facebookPageId, scopeAllPages],
  )

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (query.trim().length < 2) return
    debounceRef.current = setTimeout(() => runSearch(query), 200)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [query, runSearch])

  // Close on outside click.
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", onDown)
    return () => document.removeEventListener("mousedown", onDown)
  }, [])

  const handleSelect = (r: PlayerSearchResult) => {
    onSelect(r)
    if (clearOnSelect) setQuery("")
    setOpen(false)
  }

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery)
    if (nextQuery.trim().length < 2) {
      lastQueryRef.current = nextQuery
      setResults([])
      setOpen(false)
    }
  }

  const mode = query.startsWith("@")
    ? "username"
    : query.startsWith("!")
      ? "gamingUsername"
      : "name"

  return (
    <div ref={wrapperRef} className={`relative ${className ?? ""}`}>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          id={inputId}
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          onFocus={() => results.length > 0 && setOpen(true)}
          placeholder={placeholder}
          className="pl-9 pr-24"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={`${inputId}-listbox`}
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 text-xs text-muted-foreground">
          {isPending ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : query.length >= 2 ? (
            <Badge variant="outline" className="text-[10px] px-1 py-0">
              {mode === "username" ? "@username" : mode === "gamingUsername" ? "!gaming" : "name"}
            </Badge>
          ) : null}
        </div>
      </div>

      {open && results.length > 0 && (
        <ul
          id={`${inputId}-listbox`}
          role="listbox"
          className={`absolute z-50 mt-1 w-full max-h-80 overflow-y-auto rounded-md border bg-popover shadow-md${
            resultLayout === "command" ? " p-1.5" : ""
          }`}
        >
          {results.map((r) => (
            <li key={`${r.playerId}-${r.matchCredentialId ?? "p"}`} role="option" aria-selected="false">
              <button
                type="button"
                onClick={() => handleSelect(r)}
                className={
                  resultLayout === "command"
                    ? "group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-accent"
                    : resultLayout === "inline"
                      ? "flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-accent"
                      : "w-full flex items-start gap-3 px-3 py-2 hover:bg-accent text-left"
                }
              >
                {resultLayout === "command" ? (
                  <>
                    <span className="min-w-0 flex-1 truncate">
                      <span
                        className="text-sm font-medium"
                        style={{ color: C.ink }}
                      >
                        {r.playerName}
                      </span>
                      {r.playerUsername && (
                        <span
                          className="ml-2 text-xs"
                          style={{ color: C.inkSubtle }}
                        >
                          @{r.playerUsername}
                        </span>
                      )}
                    </span>
                    {r.matchType === "gamingUsername" && r.matchGameName && (
                      <span
                        className="hidden shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium sm:inline-flex"
                        style={{ background: C.sunken, color: C.inkMuted }}
                      >
                        <Gamepad2 className="h-3 w-3" />
                        {r.matchGameName}: {r.matchGamingUsername}
                      </span>
                    )}
                    <span
                      className="inline-flex min-w-0 max-w-[45%] shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium"
                      style={{
                        background: C.surface,
                        borderColor: C.border,
                        color: C.inkMuted,
                      }}
                    >
                      <FacebookPageIcon size="xs" />
                      <span className="truncate">
                        {r.facebookPageName ?? "Unassigned"}
                      </span>
                    </span>
                  </>
                ) : resultLayout === "inline" ? (
                  <>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                      {r.playerName}
                    </span>
                    <span
                      className="h-4 w-px shrink-0"
                      style={{ background: C.border }}
                    />
                    <span className="min-w-0 basis-[30%] truncate text-sm text-muted-foreground">
                      {r.playerUsername ? `@${r.playerUsername}` : "@unassigned"}
                    </span>
                    <span
                      className="h-4 w-px shrink-0"
                      style={{ background: C.border }}
                    />
                    <span
                      className="inline-flex min-w-0 max-w-[36%] items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium"
                      style={{
                        background: C.sunken,
                        borderColor: C.borderStrong,
                        color: C.inkMuted,
                      }}
                    >
                      <FacebookPageIcon size="xs" />
                      <span className="truncate">
                        {r.facebookPageName ?? "Unassigned page"}
                      </span>
                    </span>
                  </>
                ) : (
                  <>
                    <div className="mt-0.5 w-8 h-8 rounded-full bg-muted flex items-center justify-center shrink-0">
                      {r.matchType === "gamingUsername" ? (
                        <Gamepad2 className="h-4 w-4 text-muted-foreground" />
                      ) : r.matchType === "username" ? (
                        <AtSign className="h-4 w-4 text-muted-foreground" />
                      ) : (
                        <User className="h-4 w-4 text-muted-foreground" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{r.playerName}</p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        {r.playerUsername && (
                          <span className="text-xs text-muted-foreground ">
                            @{r.playerUsername}
                          </span>
                        )}
                        {r.matchType === "gamingUsername" && r.matchGameName && (
                          <Badge variant="secondary" className="text-[10px] px-1 py-0">
                            {r.matchGameName}: {r.matchGamingUsername}
                          </Badge>
                        )}
                        {r.facebookPageName && (
                          <Badge variant="outline" className="text-[10px] px-1 py-0">
                            {r.facebookPageName}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      {open && results.length === 0 && query.length >= 2 && !isPending && (
        <div className="absolute z-50 mt-1 w-full rounded-md border bg-popover shadow-md p-4 text-sm text-muted-foreground text-center">
          No players match.
        </div>
      )}
    </div>
  )
}
