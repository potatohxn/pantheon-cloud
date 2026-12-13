"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  Activity,
  ExternalLink,
  Power,
  Receipt,
  Search,
  UserRound,
  Users,
} from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { FacebookPageIcon } from "@/components/design/facebook-page-icon"
import { SilverButton } from "@/components/design/surface"
import { NUM, useC } from "@/lib/design/palette"
import { formatAmount } from "@/lib/format-amount"
import { formatRelativeTime } from "@/lib/format-relative-time"
import { TransactionCard, type TxRow } from "../../transactions/transactions-client"
import { TransactionDetailModal } from "@/components/transactions/transaction-detail-modal"
import {
  DetailRow,
  Modal,
  ModalHeader,
} from "../page-form-dialog"
import { updateFacebookPage } from "../actions"

type PageInfo = {
  id: string
  name: string
  isActive: boolean
  agentUserId: string | null
}

type PlayerRow = {
  id: string
  name: string
  username: string | null
  createdAt: string
  deposits: number
  redeems: number
}

const CARD_GRID =
  "grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 2xl:grid-cols-8"

export function FacebookPageProfileClient({
  page,
  transactions,
  players,
}: {
  page: PageInfo
  transactions: TxRow[]
  players: PlayerRow[]
}) {
  const C = useC()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [selectedTransactionId, setSelectedTransactionId] = useState<string | null>(
    null,
  )
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerRow | null>(null)
  const [tab, setTab] = useState("transactions")
  const [playerQuery, setPlayerQuery] = useState("")

  const normalizedQuery = playerQuery.trim().toLowerCase()
  const filteredPlayers = normalizedQuery
    ? players.filter(
        (player) =>
          player.name.toLowerCase().includes(normalizedQuery) ||
          (player.username?.toLowerCase().includes(normalizedQuery) ?? false),
      )
    : players

  const handleToggleActive = () => {
    startTransition(async () => {
      const result = await updateFacebookPage(page.id, {
        name: page.name,
        agentUserId: page.agentUserId,
        isActive: !page.isActive,
      })
      if (result?.error) {
        toast.error(result.error)
        return
      }
      toast.success(page.isActive ? "Page deactivated" : "Page activated")
      router.refresh()
    })
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <div
        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4"
        style={{ background: C.surface, borderColor: C.border }}
      >
        <div className="flex items-center gap-4">
          <FacebookPageIcon size="lg" />
          <div className="flex min-w-0 flex-wrap items-baseline gap-2">
            <span className="relative inline-block">
              <h1
                className="truncate pr-3 text-2xl font-semibold tracking-tight"
                style={{ color: C.ink }}
              >
                {page.name}
              </h1>
              <span
                className="absolute right-0 top-0.5 h-1.5 w-1.5 rounded-full"
                style={{ background: page.isActive ? C.pos : C.neg }}
                title={page.isActive ? "Active" : "Inactive"}
                aria-label={page.isActive ? "Active" : "Inactive"}
              />
            </span>
          </div>
        </div>

        <SilverButton
          type="button"
          onClick={handleToggleActive}
          disabled={isPending}
          className="gap-1.5 px-3 py-2 text-xs"
        >
          <Power className="h-3.5 w-3.5" />
          {isPending
            ? "Updating..."
            : page.isActive
              ? "Deactivate"
              : "Activate"}
        </SilverButton>
      </div>

      <div
        className="rounded-xl border p-4"
        style={{ background: C.surface, borderColor: C.border }}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4" style={{ color: C.inkMuted }} />
            <h2 className="text-sm font-semibold" style={{ color: C.ink }}>
              Detailed Breakdown
            </h2>
          </div>
          {tab === "players" && players.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search
                className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                style={{ color: C.inkSubtle }}
              />
              <input
                value={playerQuery}
                onChange={(event) => setPlayerQuery(event.target.value)}
                placeholder="Search players on this page…"
                className="h-9 w-full rounded-lg border bg-transparent pl-8 pr-3 text-xs outline-none"
                style={{ background: C.sunken, borderColor: C.border, color: C.ink }}
              />
            </div>
          )}
        </div>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList
            className="grid w-full grid-cols-2 rounded-lg border p-0.5"
            style={
              {
                background: C.sunken,
                borderColor: C.border,
                "--tab-inactive-color": C.inkMuted,
                "--tab-active-bg": C.elevated,
                "--tab-active-color": C.elevatedInk,
                "--tab-active-shadow": C.activeShadow,
              } as React.CSSProperties
            }
          >
            <ThemedTab value="transactions">
              <Receipt className="mr-1.5 h-3.5 w-3.5" />
              Transactions ({transactions.length})
            </ThemedTab>
            <ThemedTab value="players">
              <Users className="mr-1.5 h-3.5 w-3.5" />
              Players ({players.length})
            </ThemedTab>
          </TabsList>

          <TabsContent value="transactions">
            {transactions.length === 0 ? (
              <EmptyBreakdown label="Transaction" />
            ) : (
              <div className="mt-4 max-h-[600px] overflow-y-auto">
                <div className={`grid gap-3 ${CARD_GRID}`}>
                  {transactions.map((t) => (
                    <TransactionCard
                      key={t.id}
                      t={t}
                      showDate
                      onOpen={() => setSelectedTransactionId(t.id)}
                    />
                  ))}
                </div>
                {transactions.length === 200 && (
                  <p
                    className="mt-3 text-center text-[10px] font-medium uppercase tracking-wide"
                    style={{ color: C.inkSubtle }}
                  >
                    Showing newest 200
                  </p>
                )}
              </div>
            )}
          </TabsContent>

          <TabsContent value="players">
            {players.length === 0 ? (
              <EmptyBreakdown label="Player" />
            ) : filteredPlayers.length === 0 ? (
              <div
                className="mt-4 rounded-lg border border-dashed py-12 text-center text-sm"
                style={{ borderColor: C.border, color: C.inkSubtle }}
              >
                No players match “{playerQuery}”.
              </div>
            ) : (
              <div className="mt-4 max-h-[600px] overflow-y-auto">
                <div className={`grid gap-3 ${CARD_GRID}`}>
                  {filteredPlayers.map((player) => (
                    <PlayerCard
                      key={player.id}
                      player={player}
                      onOpen={() => setSelectedPlayer(player)}
                    />
                  ))}
                </div>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      <TransactionDetailModal
        transactionId={selectedTransactionId}
        onClose={() => setSelectedTransactionId(null)}
      />
      {selectedPlayer && (
        <PlayerDetailModal
          player={selectedPlayer}
          onClose={() => setSelectedPlayer(null)}
        />
      )}
    </div>
  )
}

function ThemedTab({
  value,
  children,
}: {
  value: string
  children: React.ReactNode
}) {
  return (
    <TabsTrigger
      value={value}
      className="rounded-md text-xs font-medium transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0 text-(--tab-inactive-color) data-[state=active]:[background:var(--tab-active-bg)] data-[state=active]:text-(--tab-active-color) data-[state=active]:shadow-(--tab-active-shadow) flex items-center"
    >
      {children}
    </TabsTrigger>
  )
}

function EmptyBreakdown({ label }: { label: string }) {
  const C = useC()
  return (
    <div
      className="mt-4 rounded-lg border border-dashed py-12 text-center text-sm"
      style={{ borderColor: C.border, color: C.inkSubtle }}
    >
      No {label} data for this page yet.
    </div>
  )
}

function PlayerCard({
  player,
  onOpen,
}: {
  player: PlayerRow
  onOpen: () => void
}) {
  const C = useC()
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative flex aspect-square flex-col items-center justify-center rounded-xl border p-3 text-center transition-all duration-150 ease-out hover:-translate-y-px focus-visible:-translate-y-px focus-visible:outline-none"
      style={{
        background: "var(--player-card-bg)",
        borderColor: "var(--player-card-border)",
        boxShadow: C.cardShadow,
        ["--player-card-bg" as string]: C.surface,
        ["--player-card-border" as string]: C.borderStrong,
        ["--player-card-hover-bg" as string]: C.sunken,
        ["--player-card-hover-border" as string]: C.inkSubtle,
      }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-xl opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
        style={{
          background: "var(--player-card-hover-bg)",
          boxShadow: `inset 0 0 0 1px var(--player-card-hover-border), ${C.activeShadow}`,
        }}
      />
      <span
        className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full"
        style={{
          background: C.elevated,
          color: C.elevatedInk,
          boxShadow: C.activeShadow,
        }}
      >
        <UserRound className="h-4 w-4" />
      </span>
      <p
        className="relative z-10 mt-2 max-w-full truncate text-xs"
        style={{ color: C.ink }}
        title={player.name}
      >
        {player.name}
      </p>
      <p
        className={`relative z-10 mt-1 max-w-full truncate text-[10px] ${NUM}`}
        style={{ color: C.inkSubtle }}
        title={player.username ? `@${player.username}` : undefined}
      >
        {player.username ? `@${player.username}` : "No username"}
      </p>
      <p
        className="relative z-10 mt-1.5 max-w-full truncate text-[8px]"
        style={{ color: C.inkSubtle }}
        title={formatRelativeTime(player.createdAt)}
      >
        {formatRelativeTime(player.createdAt)}
      </p>
    </button>
  )
}

function PlayerDetailModal({
  player,
  onClose,
}: {
  player: PlayerRow
  onClose: () => void
}) {
  const C = useC()

  return (
    <Modal onDismiss={onClose}>
      <ModalHeader
        icon={<UserRound className="h-4 w-4" />}
        title="Player details"
        subtitle="Cached player totals."
        onClose={onClose}
      />

      <div className="space-y-4 p-5">
        <div
          className="flex items-center gap-3 rounded-lg border p-3"
          style={{ background: C.sunken, borderColor: C.border }}
        >
          <span
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
            style={{
              background: C.elevated,
              color: C.elevatedInk,
              boxShadow: C.activeShadow,
            }}
          >
            <UserRound className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p
              className="truncate text-base font-semibold"
              style={{ color: C.ink }}
            >
              {player.name}
            </p>
            <p className={`mt-0.5 truncate text-xs ${NUM}`} style={{ color: C.inkMuted }}>
              {player.username ? `@${player.username}` : "No username"}
            </p>
          </div>
          <Link
            href={`/playerbase/${player.id}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open profile in new tab"
            title="Open profile in new tab"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0"
            style={{
              background: C.elevated,
              color: C.elevatedInk,
              boxShadow: C.activeShadow,
            }}
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <DetailRow
            label="Deposits"
            value={formatAmount(player.deposits)}
          />
          <DetailRow
            label="Redeems"
            value={formatAmount(player.redeems)}
          />
          <DetailRow
            label="Created"
            value={formatRelativeTime(player.createdAt)}
          />
        </div>
      </div>
    </Modal>
  )
}
