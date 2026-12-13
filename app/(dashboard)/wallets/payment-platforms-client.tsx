"use client"

import { useMemo, useState } from "react"
import { Plus, Search, Wallet, X } from "lucide-react"
import { useC } from "@/lib/design/palette"
import { SilverButton } from "@/components/design/surface"
import { WalletIcon } from "@/components/design/wallet-icon"
import { PlatformFormDialog } from "./platform-form-dialog"
import { PlatformDetailDialog } from "./platform-detail-dialog"

type Account = {
  id: string
  name: string
  address: string | null
  isActive: boolean
  createdAt: Date
  parentId: string | null
  createdByName: string | null
}

type ServiceOption = { id: string; name: string }

type StatusFilter = "all" | "active" | "inactive"

export function PaymentPlatformsClient({
  services,
  accounts,
}: {
  services: ServiceOption[]
  accounts: Account[]
}) {
  const C = useC()

  const serviceNameById = useMemo(
    () => new Map(services.map((s) => [s.id, s.name])),
    [services],
  )

  const [search, setSearch] = useState("")
  const [serviceFilter, setServiceFilter] = useState<string>("all")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active")
  const [detail, setDetail] = useState<Account | null>(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return accounts.filter((a) => {
      if (serviceFilter !== "all" && a.parentId !== serviceFilter) return false
      if (statusFilter === "active" && !a.isActive) return false
      if (statusFilter === "inactive" && a.isActive) return false
      if (q && !a.name.toLowerCase().includes(q)) return false
      return true
    })
  }, [accounts, search, serviceFilter, statusFilter])

  const statusChips: { id: StatusFilter; name: string }[] = [
    { id: "all", name: "All" },
    { id: "active", name: "Active" },
    { id: "inactive", name: "Inactive" },
  ]

  const serviceChips = [
    { id: "all", name: "All services" },
    ...services.map((s) => ({ id: s.id, name: s.name })),
  ]

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      {/* Header */}
      <div className="flex flex-col items-center gap-1 text-center">
        <h1
          className="text-2xl font-semibold tracking-tight"
          style={{ color: C.ink }}
        >
          Payment Platforms
        </h1>
        <p className="text-sm" style={{ color: C.inkMuted }}>
          Wallets used for deposits and redeems.
        </p>
      </div>

      {/* Filters + Search (single row) */}
      <div
        className="flex flex-wrap items-center gap-3 rounded-xl border p-3"
        style={{ background: C.surface, borderColor: C.border }}
      >
        <div className="flex max-w-full flex-wrap items-center gap-3">
          <ChipStrip
            items={statusChips}
            activeId={statusFilter}
            onChange={setStatusFilter}
          />
          <ChipStrip
            items={serviceChips}
            activeId={serviceFilter}
            onChange={setServiceFilter}
            scroll
          />
        </div>
        <div className="w-full sm:ml-auto sm:w-auto">
          <SearchForm value={search} onChange={setSearch} />
        </div>
      </div>

      {/* Results */}
      <div
        className="rounded-xl border p-4"
        style={{ background: C.surface, borderColor: C.border }}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4" style={{ color: C.inkMuted }} />
            <h2 className="text-sm font-semibold" style={{ color: C.ink }}>
              Wallets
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
          <PlatformFormDialog
            mode="create"
            kind="account"
            services={services}
            trigger={
              <SilverButton type="button" className="gap-1.5 px-3 py-1.5">
                <Plus className="h-3.5 w-3.5" />
                Add Wallet
              </SilverButton>
            }
          />
        </div>

        {filtered.length === 0 ? (
          <div
            className="rounded-lg border border-dashed py-16 text-center text-sm"
            style={{ borderColor: C.border, color: C.inkSubtle }}
          >
            {accounts.length === 0
              ? "No wallets yet. Add one to get started."
              : "No wallets match the current filters."}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 2xl:grid-cols-8">
            {filtered.map((a) => (
              <PlatformCard
                key={a.id}
                name={a.name}
                sub={
                  a.parentId
                    ? serviceNameById.get(a.parentId) ?? "—"
                    : undefined
                }
                isActive={a.isActive}
                onClick={() => setDetail(a)}
              />
            ))}
          </div>
        )}
      </div>

      {detail && (
        <PlatformDetailDialog
          platform={detail}
          kind="account"
          services={services}
          serviceName={
            detail.parentId
              ? serviceNameById.get(detail.parentId) ?? null
              : null
          }
          onClose={() => setDetail(null)}
        />
      )}
    </div>
  )
}

// ─── Local primitives (mirrors transactions-client.tsx) ──────────────────────

function ChipStrip<T extends string>({
  items,
  activeId,
  onChange,
  scroll,
}: {
  items: { id: T; name: string }[]
  activeId: T
  onChange: (next: T) => void
  scroll?: boolean
}) {
  const C = useC()
  return (
    <div
      className={`inline-flex flex-nowrap rounded-lg border p-0.5 ${
        scroll ? "max-w-full overflow-x-auto" : ""
      }`}
      style={{ borderColor: C.border, background: C.sunken }}
    >
      {items.map((it) => {
        const active = it.id === activeId
        return (
          <button
            key={it.id}
            type="button"
            onClick={() => onChange(it.id)}
            className="whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors"
            style={
              active
                ? {
                    background: C.elevated,
                    color: C.elevatedInk,
                    boxShadow: C.activeShadow,
                  }
                : { color: C.inkMuted, background: "transparent" }
            }
          >
            {it.name}
          </button>
        )
      })}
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
    <div className="flex w-full items-center gap-2 sm:w-auto">
      <div className="relative w-full sm:w-64">
        <Search
          className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
          style={{ color: C.inkSubtle }}
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Search account name…"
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
          className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium transition-colors"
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

// Canonical payment-platform card — square, hairline border, centered. The
// brand-coloured <WalletIcon> resolves the platform name (and its parent
// service) against the brand registry; unknown names get the silver-chip
// fallback automatically.
function PlatformCard({
  name,
  sub,
  isActive,
  onClick,
}: {
  name: string
  sub?: string
  isActive: boolean
  onClick: () => void
}) {
  const C = useC()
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

      {/* Status dot — top-right corner */}
      <span
        className="absolute right-2.5 top-2.5 z-10 h-2 w-2 rounded-full"
        style={{ background: isActive ? C.pos : C.inkSubtle }}
        title={isActive ? "Active" : "Inactive"}
      />

      <span className="relative z-10">
        <WalletIcon name={name} parentName={sub} size="md" />
      </span>

      <p
        className="relative z-10 mt-2 max-w-full truncate text-xs"
        style={{ color: C.ink }}
        title={name}
      >
        {name}
      </p>
      {sub && (
        <p
          className="relative z-10 mt-0.5 max-w-full truncate text-[10px]"
          style={{ color: C.inkSubtle }}
          title={sub}
        >
          {sub}
        </p>
      )}
    </button>
  )
}
