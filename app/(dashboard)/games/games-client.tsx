"use client"

import { useMemo, useState } from "react"
import { Gamepad2, Plus, Search, X } from "lucide-react"
import { NUM, useC } from "@/lib/design/palette"
import { SilverButton } from "@/components/design/surface"
import { GameFormDialog } from "./game-form-dialog"
import { GameDetailDialog } from "./game-detail-dialog"

type Game = {
  id: string
  name: string
  createdAt: Date
}

export function GamesClient({
  games,
  canCreateGame,
}: {
  games: Game[]
  canCreateGame: boolean
}) {
  const C = useC()

  const [search, setSearch] = useState("")
  const [detail, setDetail] = useState<Game | null>(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return games
    return games.filter((g) => g.name.toLowerCase().includes(q))
  }, [games, search])

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      {/* Header */}
      <div className="flex flex-col items-center gap-1 text-center">
        <h1
          className="text-2xl font-semibold tracking-tight"
          style={{ color: C.ink }}
        >
          Games
        </h1>
        <p className="text-sm" style={{ color: C.inkMuted }}>
          Catalog of game titles referenced by transactions.
        </p>
      </div>

      {/* Search */}
      <div
        className="flex flex-wrap items-center gap-3 rounded-xl border p-3"
        style={{ background: C.surface, borderColor: C.border }}
      >
        <SearchForm value={search} onChange={setSearch} />
      </div>

      {/* Results */}
      <div
        className="rounded-xl border p-4"
        style={{ background: C.surface, borderColor: C.border }}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Gamepad2 className="h-4 w-4" style={{ color: C.inkMuted }} />
            <h2 className="text-sm font-semibold" style={{ color: C.ink }}>
              Games
            </h2>
            <span
              className="rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide tabular-nums"
              style={{
                borderColor: C.border,
                color: C.inkMuted,
                background: C.sunken,
              }}
            >
              {filtered.length} {filtered.length === 1 ? "match" : "matches"}
            </span>
          </div>
          {canCreateGame && (
            <GameFormDialog
              mode="create"
              trigger={
                <SilverButton type="button" className="gap-1.5 px-3 py-1.5">
                  <Plus className="h-3.5 w-3.5" />
                  Add New Game
                </SilverButton>
              }
            />
          )}
        </div>

        {filtered.length === 0 ? (
          <div
            className="rounded-lg border border-dashed py-16 text-center text-sm"
            style={{ borderColor: C.border, color: C.inkSubtle }}
          >
            {games.length === 0
              ? "No games yet. Add one to get started."
              : "No games match the current search."}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 2xl:grid-cols-8">
            {filtered.map((g) => (
              <GameCard
                key={g.id}
                name={g.name}
                onClick={() => setDetail(g)}
              />
            ))}
          </div>
        )}
      </div>

      {detail && (
        <GameDetailDialog game={detail} onClose={() => setDetail(null)} />
      )}
    </div>
  )
}

function SearchForm({
  value,
  onChange,
}: {
  value: string
  onChange: (next: string) => void
}) {
  const C = useC()
  return (
      <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
      <div className="relative flex-1">
        <Search
          className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
          style={{ color: C.inkSubtle }}
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Search game name…"
          className="h-9 w-full rounded-lg border bg-transparent pl-8 pr-3 text-xs outline-none transition-colors placeholder:opacity-70 focus:ring-2"
          style={{
            borderColor: C.border,
            background: C.sunken,
            color: C.ink,
          }}
        />
      </div>
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          className="inline-flex h-9 items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium transition-colors"
          style={{
            color: C.inkMuted,
            border: `1px solid ${C.border}`,
            background: C.surface,
          }}
        >
          <X className="h-3 w-3" />
          Clear
        </button>
      )}
    </div>
  )
}

function GameCard({ name, onClick }: { name: string; onClick: () => void }) {
  const C = useC()
  const initials = getInitials(name)
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex aspect-square flex-col items-center justify-center rounded-xl border p-3 text-center transition-all duration-150 ease-out hover:-translate-y-px focus-visible:-translate-y-px focus-visible:outline-none"
      style={{
        background: "var(--tx-card-bg)",
        borderColor: "var(--tx-card-border)",
        boxShadow: C.cardShadow,
        ["--tx-card-bg" as string]: C.surface,
        ["--tx-card-border" as string]: C.borderStrong,
        ["--tx-card-hover-bg" as string]: C.sunken,
        ["--tx-card-hover-border" as string]: C.inkSubtle,
      }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-xl opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
        style={{
          background: "var(--tx-card-hover-bg)",
          boxShadow: `inset 0 0 0 1px var(--tx-card-hover-border), ${C.activeShadow}`,
        }}
      />

      <span
        className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-xs ${NUM}`}
        style={{
          background: C.elevated,
          color: C.elevatedInk,
          boxShadow: C.activeShadow,
        }}
      >
        {initials}
      </span>

      <p
        className="relative z-10 mt-2 max-w-full truncate text-xs"
        style={{ color: C.ink }}
        title={name}
      >
        {name}
      </p>
    </button>
  )
}

function getInitials(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9 ]/g, " ").trim()
  if (!cleaned) return "—"
  const parts = cleaned.split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}
