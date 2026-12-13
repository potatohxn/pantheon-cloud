"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Gamepad2,
  Plus,
  Receipt,
  TrendingUp,
  X,
} from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { FacebookPageIcon } from "@/components/design/facebook-page-icon"
import { NUM, useC } from "@/lib/design/palette"
import { formatAmount } from "@/lib/format-amount"
import { TransactionCard, type TxRow } from "../../transactions/transactions-client"
import { TransactionDetailModal } from "@/components/transactions/transaction-detail-modal"
import { CredentialsDialog } from "../credentials-dialog"
import { PlayerAnalyzeDialog } from "./player-analyze-dialog"
import { PlayerAvatarEditor, PlayerNameHistoryButton } from "./edit-name-dialog"

type PlayerInfo = {
  id: string
  name: string
  username: string | null
  facebookPage: { id: string; name: string } | null
}

type Kpis = {
  deposits: number
  redeems: number
  netProfit: number
}

type Game = {
  id: string
  name: string
}

type Credential = {
  id: string
  gameId: string
  gameName: string
  gamingUsername: string
}

const TX_GRID =
  "grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 2xl:grid-cols-8"

export function PlayerProfileClient({
  player,
  kpis,
  transactions,
  games,
  credentials,
  canEditName,
  nameHistoryCount,
  openAddGame = false,
}: {
  player: PlayerInfo
  kpis: Kpis
  transactions: TxRow[]
  games: Game[]
  credentials: Credential[]
  canEditName: boolean
  nameHistoryCount: number
  /** Open the "add game" form on arrival (set right after adding a player). */
  openAddGame?: boolean
}) {
  const C = useC()
  const canAddGame = games.some(
    (game) => !credentials.some((credential) => credential.gameId === game.id),
  )
  const [selectedTransactionId, setSelectedTransactionId] = useState<string | null>(
    null,
  )
  const [credentialsDialogMode, setCredentialsDialogMode] = useState<
    "manage" | "add" | null
  >(openAddGame && canAddGame ? "add" : null)
  // A player with no game account yet can't have transactions — start on the
  // tab where one is added.
  const [activeTab, setActiveTab] = useState(
    openAddGame || credentials.length === 0 ? "credentials" : "transactions",
  )
  const [gameFilter, setGameFilter] = useState<string | null>(null)

  // Drop ?addGame=1 once handled so a reload doesn't reopen the form.
  useEffect(() => {
    if (!openAddGame) return
    const url = new URL(window.location.href)
    url.searchParams.delete("addGame")
    window.history.replaceState(null, "", url.pathname + url.search + url.hash)
  }, [openAddGame])

  const visibleTransactions = gameFilter
    ? transactions.filter((t) => t.gameId === gameFilter)
    : transactions

  const activeGameName = gameFilter
    ? (transactions.find((t) => t.gameId === gameFilter)?.gameName ?? null)
    : null

  // Jump from a game-account card straight to its transactions.
  const showGameTransactions = (gameId: string) => {
    setGameFilter(gameId)
    setActiveTab("transactions")
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <div
        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4"
        style={{ background: C.surface, borderColor: C.border }}
      >
        <div className="flex min-w-0 items-center gap-4">
          <PlayerAvatarEditor
            playerId={player.id}
            name={player.name}
            canEdit={canEditName}
          />
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h1
              className="truncate text-2xl font-semibold tracking-tight"
              style={{ color: C.ink }}
            >
              {player.name}
            </h1>
            {player.username && (
              <>
                <span className="text-sm" style={{ color: C.inkSubtle }} aria-hidden="true">
                  —
                </span>
                <span
                  className={`truncate text-sm ${NUM}`}
                  style={{ color: C.inkMuted }}
                  title={`@${player.username}`}
                >
                  @{player.username}
                </span>
              </>
            )}
            <PlayerNameHistoryButton
              playerId={player.id}
              name={player.name}
              historyCount={nameHistoryCount}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PlayerAnalyzeDialog playerId={player.id} playerName={player.name} />
          {player.facebookPage && (
            <Link
              href={`/facebook-pages/${player.facebookPage.id}`}
              className="inline-flex max-w-full items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0"
              style={{
                color: C.inkMuted,
                background: C.sunken,
                borderColor: C.border,
              }}
              title={player.facebookPage.name}
            >
              <FacebookPageIcon size="sm" />
              <span className="truncate">{player.facebookPage.name}</span>
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <KpiCard
          label="Deposits"
          value={formatAmount(kpis.deposits)}
          valueColor={C.ink}
          subtext="Completed deposits"
          icon={<ArrowDownLeft className="h-4 w-4" />}
        />
        <KpiCard
          label="Redeems"
          value={formatAmount(kpis.redeems)}
          valueColor={C.ink}
          subtext="Paid redeems"
          icon={<ArrowUpRight className="h-4 w-4" />}
        />
        <KpiCard
          label="Net Profit"
          value={formatAmount(kpis.netProfit)}
          valueColor={kpis.netProfit >= 0 ? C.pos : C.neg}
          subtext="Deposits - Redeems"
          icon={<TrendingUp className="h-4 w-4" />}
        />
      </div>

      <div
        className="rounded-xl border p-4"
        style={{ background: C.surface, borderColor: C.border }}
      >
        <div className="mb-4 flex items-center gap-2">
          <Activity className="h-4 w-4" style={{ color: C.inkMuted }} />
          <h2 className="text-sm font-semibold" style={{ color: C.ink }}>
            Detailed Breakdown
          </h2>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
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
            <ThemedTab value="credentials">
              <Gamepad2 className="mr-1.5 h-3.5 w-3.5" />
              Gaming Usernames ({credentials.length})
            </ThemedTab>
          </TabsList>

          <TabsContent value="transactions">
            {transactions.length === 0 ? (
              <EmptyBreakdown label="Transaction" />
            ) : (
              <>
                {gameFilter !== null && (
                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={() => setGameFilter(null)}
                      className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none"
                      style={{
                        background: C.elevated,
                        color: C.elevatedInk,
                        borderColor: "transparent",
                        boxShadow: C.activeShadow,
                      }}
                      title="Clear game filter"
                    >
                      <Gamepad2 className="h-3.5 w-3.5" />
                      {activeGameName ?? "Selected game"}
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
                <div className="mt-4 max-h-[600px] overflow-y-auto">
                  {visibleTransactions.length === 0 ? (
                    <div
                      className="rounded-lg border border-dashed py-12 text-center text-sm"
                      style={{ borderColor: C.border, color: C.inkSubtle }}
                    >
                      No transactions for this game.
                    </div>
                  ) : (
                    <div className={`grid gap-3 ${TX_GRID}`}>
                      {visibleTransactions.map((t) => (
                        <TransactionCard
                          key={t.id}
                          t={t}
                          showDate
                          showStatusLabel
                          onOpen={() => setSelectedTransactionId(t.id)}
                        />
                      ))}
                    </div>
                  )}
                  {gameFilter === null && transactions.length === 200 && (
                    <p
                      className="mt-3 text-center text-[10px] font-medium uppercase tracking-wide"
                      style={{ color: C.inkSubtle }}
                    >
                      Showing newest 200
                    </p>
                  )}
                </div>
              </>
            )}
          </TabsContent>

          <TabsContent value="credentials">
            <CredentialsPanel
              credentials={credentials}
              canAdd={canAddGame}
              onManage={() => setCredentialsDialogMode("manage")}
              onAdd={() => setCredentialsDialogMode("add")}
              onShowTransactions={showGameTransactions}
            />
          </TabsContent>
        </Tabs>
      </div>

      <TransactionDetailModal
        transactionId={selectedTransactionId}
        onClose={() => setSelectedTransactionId(null)}
      />
      {credentialsDialogMode && (
        <CredentialsDialog
          key={credentialsDialogMode}
          playerId={player.id}
          playerName={player.name}
          games={games}
          open
          onOpenChange={(open) => {
            if (!open) setCredentialsDialogMode(null)
          }}
          initialAddOpen={credentialsDialogMode === "add"}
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
      className="flex items-center rounded-md text-xs font-medium transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0 text-(--tab-inactive-color) data-[state=active]:[background:var(--tab-active-bg)] data-[state=active]:text-(--tab-active-color) data-[state=active]:shadow-(--tab-active-shadow)"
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
      No {label} data for this player yet.
    </div>
  )
}

function KpiCard({
  label,
  value,
  valueColor,
  subtext,
  icon,
}: {
  label: string
  value: string
  valueColor: string
  subtext: string
  icon: React.ReactNode
}) {
  const C = useC()
  return (
    <div
      className="rounded-xl border p-4"
      style={{ background: C.surface, borderColor: C.border }}
    >
      <div className="mb-3 flex items-center justify-between">
        <span
          className="text-xs font-medium uppercase tracking-wide"
          style={{ color: C.inkMuted }}
        >
          {label}
        </span>
        <span style={{ color: C.inkSubtle }}>{icon}</span>
      </div>
      <p className={`text-2xl tracking-tight ${NUM}`} style={{ color: valueColor }}>
        {value}
      </p>
      <p className="mt-1 text-xs" style={{ color: C.inkSubtle }}>
        {subtext}
      </p>
    </div>
  )
}

function CredentialsPanel({
  credentials,
  canAdd,
  onManage,
  onAdd,
  onShowTransactions,
}: {
  credentials: Credential[]
  canAdd: boolean
  onManage: () => void
  onAdd: () => void
  onShowTransactions: (gameId: string) => void
}) {
  return (
    <div className="mt-4 max-h-[600px] overflow-y-auto">
      <div className={`grid gap-3 ${TX_GRID}`}>
        {credentials.map((credential) => (
          <CredentialCard
            key={credential.id}
            credential={credential}
            onOpen={onManage}
            onShowTransactions={() => onShowTransactions(credential.gameId)}
          />
        ))}
        <AddGameCard onOpen={onAdd} disabled={!canAdd} />
      </div>
    </div>
  )
}

function CredentialCard({
  credential,
  onOpen,
  onShowTransactions,
}: {
  credential: Credential
  onOpen: () => void
  onShowTransactions: () => void
}) {
  const C = useC()
  return (
    <div
      className="group relative aspect-square rounded-xl border transition-all duration-150 ease-out hover:-translate-y-px focus-within:-translate-y-px"
      style={{
        background: "var(--credential-card-bg)",
        borderColor: "var(--credential-card-border)",
        boxShadow: C.cardShadow,
        ["--credential-card-bg" as string]: C.surface,
        ["--credential-card-border" as string]: C.borderStrong,
        ["--credential-card-hover-bg" as string]: C.sunken,
        ["--credential-card-hover-border" as string]: C.inkSubtle,
      }}
    >
      <CardHoverOverlay />

      {/* Corner action — jump to this game's transactions. */}
      <button
        type="button"
        onClick={onShowTransactions}
        title={`View ${credential.gameName} transactions`}
        aria-label={`View ${credential.gameName} transactions`}
        className="absolute right-2 top-2 z-20 inline-flex h-6 w-6 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2"
        style={{
          background: C.sunken,
          borderColor: C.border,
          color: C.inkMuted,
        }}
      >
        <Receipt className="h-3.5 w-3.5" />
      </button>

      {/* Main body — open the manage dialog. */}
      <button
        type="button"
        onClick={onOpen}
        className="relative z-10 flex h-full w-full flex-col items-center justify-center rounded-xl p-3 text-center focus-visible:outline-none"
      >
        <span
          className="flex h-8 w-8 items-center justify-center rounded-full"
          style={{
            background: C.elevated,
            color: C.elevatedInk,
            boxShadow: C.activeShadow,
          }}
        >
          <Gamepad2 className="h-4 w-4" />
        </span>
        <p
          className="mt-2 max-w-full truncate text-xs"
          style={{ color: C.ink }}
          title={credential.gameName}
        >
          {credential.gameName}
        </p>
        <p
          className={`mt-1 max-w-full truncate text-[10px] ${NUM}`}
          style={{ color: C.inkSubtle }}
          title={`@${credential.gamingUsername}`}
        >
          @{credential.gamingUsername}
        </p>
      </button>
    </div>
  )
}

function AddGameCard({
  onOpen,
  disabled,
}: {
  onOpen: () => void
  disabled: boolean
}) {
  const C = useC()
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={disabled}
      title={disabled ? "All active games already have usernames" : "Add game"}
      className="group relative flex aspect-square flex-col items-center justify-center rounded-xl border p-3 text-center transition-all duration-150 ease-out hover:-translate-y-px focus-visible:-translate-y-px focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
      style={{
        background: "var(--credential-card-bg)",
        borderColor: "var(--credential-card-border)",
        boxShadow: C.cardShadow,
        ["--credential-card-bg" as string]: C.surface,
        ["--credential-card-border" as string]: C.borderStrong,
        ["--credential-card-hover-bg" as string]: C.sunken,
        ["--credential-card-hover-border" as string]: C.inkSubtle,
      }}
    >
      <CardHoverOverlay />
      <span
        className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full"
        style={{
          background: C.elevated,
          color: C.elevatedInk,
          boxShadow: C.activeShadow,
        }}
      >
        <Plus className="h-4 w-4" />
      </span>
      <p className="relative z-10 mt-2 text-xs" style={{ color: C.ink }}>
        Add Game
      </p>
    </button>
  )
}

function CardHoverOverlay() {
  const C = useC()
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 rounded-xl opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
      style={{
        background: "var(--credential-card-hover-bg)",
        boxShadow: `inset 0 0 0 1px var(--credential-card-hover-border), ${C.activeShadow}`,
      }}
    />
  )
}
