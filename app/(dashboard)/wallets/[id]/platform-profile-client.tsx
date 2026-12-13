"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { formatInTimeZone } from "date-fns-tz"
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Power,
  Receipt,
  SlidersHorizontal,
  Wallet,
} from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { SilverButton } from "@/components/design/surface"
import { WalletIcon } from "@/components/design/wallet-icon"
import { NUM, useC } from "@/lib/design/palette"
import { formatAmount } from "@/lib/format-amount"
import { TransactionCard, type TxRow } from "../../transactions/transactions-client"
import { TransactionDetailModal } from "@/components/transactions/transaction-detail-modal"
import { updatePaymentPlatform } from "../actions"
import { WalletBalanceActionDialog } from "./wallet-balance-action-dialog"

type PlatformInfo = {
  id: string
  name: string
  address: string | null
  isActive: boolean
  createdAt: string
  parentId: string | null
  parentName: string | null
}

type Kpis = {
  balance: number
  deposits: number
  depositCount: number
  redeems: number
  redeemCount: number
}

type WalletOption = {
  id: string
  name: string
  address: string | null
  isActive: boolean
  serviceId: string | null
  serviceName: string | null
}

type ServiceOption = {
  id: string
  name: string
}

type ActivityItem =
  | {
      id: string
      kind: "wallet-created"
      actorUsername: string | null
      createdAt: string
    }
  | {
      id: string
      kind: "activity"
      description: string
      amount: number | null
      actorUsername: string | null
      createdAt: string
    }
  | {
      id: string
      kind: "transfer-in" | "transfer-out"
      counterpartyName: string
      counterpartyId: string
      amount: number
      createdAt: string
    }

const TX_GRID =
  "grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 2xl:grid-cols-8"

export function PlatformProfileClient({
  platform,
  canManageWalletMovements,
  walletOptions,
  serviceOptions,
  kpis,
  transactions,
  activity,
}: {
  platform: PlatformInfo
  canManageWalletMovements: boolean
  walletOptions: WalletOption[]
  serviceOptions: ServiceOption[]
  kpis: Kpis
  transactions: TxRow[]
  activity: ActivityItem[]
}) {
  const C = useC()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [selectedTransactionId, setSelectedTransactionId] = useState<string | null>(
    null,
  )

  // Oldest first so the row numbers read 01 = oldest … N = newest. createdAt is
  // a UTC ISO string, so a plain string compare is chronological.
  const sortedActivity = [...activity].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  )

  const handleToggleActive = () => {
    startTransition(async () => {
      const result = await updatePaymentPlatform(platform.id, {
        name: platform.name,
        address: platform.address,
        isActive: !platform.isActive,
        parentId: platform.parentId,
      })
      if (result?.error) {
        toast.error(result.error)
        return
      }
      toast.success(platform.isActive ? "Wallet deactivated" : "Wallet activated")
      router.refresh()
    })
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      {/* Header block — icon · status stripe · name + address, Activate on right */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4"
        style={{ background: C.surface, borderColor: C.border }}
      >
        <div className="flex items-center gap-4">
          <WalletIcon
            name={platform.name}
            parentName={platform.parentName}
            size="lg"
          />
          <div className="flex min-w-0 flex-wrap items-baseline gap-2">
            <span className="relative inline-block">
              <h1
                className="truncate pr-3 text-2xl font-semibold tracking-tight"
                style={{ color: C.ink }}
              >
                {platform.name}
              </h1>
              {/* Status dot — top-right of the name */}
              <span
                className="absolute right-0 top-0.5 h-1.5 w-1.5 rounded-full"
                style={{ background: platform.isActive ? C.pos : C.neg }}
                title={platform.isActive ? "Active" : "Inactive"}
                aria-label={platform.isActive ? "Active" : "Inactive"}
              />
            </span>
            {platform.address && (
              <>
                <span
                  className="text-sm"
                  style={{ color: C.inkSubtle }}
                  aria-hidden="true"
                >
                  —
                </span>
                <span
                  className={`truncate text-sm ${NUM}`}
                  style={{ color: C.inkMuted }}
                  title={platform.address}
                >
                  {platform.address}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {platform.parentId && canManageWalletMovements && (
            <>
              <WalletBalanceActionDialog
                kind="transfer"
                wallet={platform}
                walletOptions={walletOptions}
                serviceOptions={serviceOptions}
                trigger={
                  <SilverButton
                    type="button"
                    className="gap-1.5 px-3 py-2 text-xs"
                    disabled={walletOptions.length === 0}
                    title={
                      walletOptions.length === 0
                        ? "Add another wallet first"
                        : undefined
                    }
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    Transfer
                  </SilverButton>
                }
              />
              <WalletBalanceActionDialog
                kind="cashout"
                wallet={platform}
                walletOptions={walletOptions}
                serviceOptions={serviceOptions}
                trigger={
                  <SilverButton
                    type="button"
                    className="gap-1.5 px-3 py-2 text-xs"
                  >
                    <Banknote className="h-3.5 w-3.5" />
                    Cashout
                  </SilverButton>
                }
              />
              <WalletBalanceActionDialog
                kind="adjust"
                wallet={platform}
                walletOptions={walletOptions}
                serviceOptions={serviceOptions}
                trigger={
                  <SilverButton
                    type="button"
                    className="gap-1.5 px-3 py-2 text-xs"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Adjust
                  </SilverButton>
                }
              />
            </>
          )}
          <SilverButton
            type="button"
            onClick={handleToggleActive}
            disabled={isPending}
            className="gap-1.5 px-3 py-2 text-xs"
          >
            <Power className="h-3.5 w-3.5" />
            {isPending
              ? "Updating…"
              : platform.isActive
                ? "Deactivate"
                : "Activate"}
          </SilverButton>
        </div>
      </div>

      {/* KPI row — 3 cards, all-time */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <KpiCard
          label="Balance"
          value={formatAmount(kpis.balance)}
          valueColor={
            kpis.balance > 0 ? C.pos : kpis.balance < 0 ? C.neg : C.ink
          }
          subtext="Includes transfers, cashouts and adjustments"
          icon={<Wallet className="h-4 w-4" />}
        />
        <KpiCard
          label="Deposits"
          value={formatAmount(kpis.deposits)}
          valueColor={C.ink}
          subtext={`${kpis.depositCount} completed`}
          icon={<ArrowDownLeft className="h-4 w-4" />}
        />
        <KpiCard
          label="Redeems"
          value={formatAmount(kpis.redeems)}
          valueColor={C.ink}
          subtext={`${kpis.redeemCount} completed`}
          icon={<ArrowUpRight className="h-4 w-4" />}
        />
      </div>

      {/* Tabs: Transactions | Activity */}
      {/* Detailed breakdown — mirrors /audit/analysis section chrome */}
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
        <Tabs defaultValue="transactions">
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
            <ThemedTab value="activity">
              <Banknote className="mr-1.5 h-3.5 w-3.5" />
              Activity ({activity.length})
            </ThemedTab>
          </TabsList>

          <TabsContent value="transactions">
            {transactions.length === 0 ? (
              <EmptyBreakdown label="Transaction" />
            ) : (
              <div className="mt-4 max-h-[600px] overflow-y-auto">
                <div className={`grid gap-3 ${TX_GRID}`}>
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

          <TabsContent value="activity">
            {activity.length === 0 ? (
              <EmptyBreakdown label="Activity" />
            ) : (
              <div className="mt-4 max-h-[600px] overflow-y-auto">
                <div className="space-y-2">
                  {sortedActivity.map((item, idx) => (
                    <ActivityBreakdownRow
                      key={`${item.kind}-${item.id}`}
                      item={item}
                      idx={idx}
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
    </div>
  )
}

// ─── Themed tab trigger (CSS-var pattern) ─────────────────────────────────────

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
      // CSS vars set by the parent TabsList. The `background` longhand is
      // required because `bg-(--var)` compiles to background-color and drops
      // the gradient.
      className="rounded-md text-xs font-medium transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0 text-(--tab-inactive-color) data-[state=active]:[background:var(--tab-active-bg)] data-[state=active]:text-(--tab-active-color) data-[state=active]:shadow-(--tab-active-shadow) flex items-center"
    >
      {children}
    </TabsTrigger>
  )
}

// ─── Empty state (analytics-breakdown style) ─────────────────────────────────

function EmptyBreakdown({ label }: { label: string }) {
  const C = useC()
  return (
    <div
      className="mt-4 rounded-lg border border-dashed py-12 text-center text-sm"
      style={{ borderColor: C.border, color: C.inkSubtle }}
    >
      No {label} data for this wallet yet.
    </div>
  )
}

// ─── KPI card (left-aligned) ─────────────────────────────────────────────────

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
      <p
        className={`text-2xl tracking-tight ${NUM}`}
        style={{ color: valueColor }}
      >
        {value}
      </p>
      <p className="mt-1 text-xs" style={{ color: C.inkSubtle }}>
        {subtext}
      </p>
    </div>
  )
}

// ─── Activity breakdown row (analytics-style: numbered eyebrow + stats grid) ─

function ActivityBreakdownRow({
  item,
  idx,
}: {
  item: ActivityItem
  idx: number
}) {
  const C = useC()
  const time = formatInTimeZone(
    new Date(item.createdAt),
    "Asia/Dhaka",
    "d MMM yyyy, h:mm a",
  )

  const isTransferIn = item.kind === "transfer-in"
  const isTransferOut = item.kind === "transfer-out"
  const isStatusChange =
    item.kind === "activity" &&
    (item.description === "Wallet activated" ||
      item.description === "Wallet deactivated")
  const isCashout =
    item.kind === "activity" && item.description.startsWith("Cashout")

  const title =
    item.kind === "wallet-created"
      ? "Wallet created"
      : item.kind === "activity"
      ? item.description
      : isTransferIn
        ? "Transfer in"
        : "Transfer out"

  const kindLabel =
    item.kind === "wallet-created"
      ? "Creation"
      : item.kind === "activity"
        ? isStatusChange
          ? "Status change"
          : isCashout
            ? "Cashout"
            : "Manual"
        : isTransferIn
          ? "Transfer in"
          : "Transfer out"

  const amount =
    item.kind === "wallet-created"
      ? null
      : item.kind === "activity"
        ? item.amount
        : item.amount
  const amountStr =
    amount == null
      ? "—"
      : `${amount < 0 ? "-" : ""}${formatAmount(Math.abs(amount))}`
  const amountColor = isTransferIn
    ? C.pos
    : isTransferOut
      ? C.neg
      : amount != null && amount < 0
        ? C.neg
        : amount != null && amount > 0
          ? C.pos
          : C.ink

  const counterparty =
    item.kind === "transfer-in" || item.kind === "transfer-out"
      ? item.counterpartyName
      : null
  const counterpartyHref =
    item.kind === "transfer-in" || item.kind === "transfer-out"
      ? `/wallets/${item.counterpartyId}`
      : null
  const actor =
    item.kind === "wallet-created" || item.kind === "activity"
      ? item.actorUsername
      : null

  return (
    <div
      className="rounded-lg border p-3"
      style={{ borderColor: C.border, background: C.surface }}
    >
      <div className="mb-3 flex items-baseline gap-2">
        <span className={`text-xs ${NUM}`} style={{ color: C.inkSubtle }}>
          {String(idx + 1).padStart(2, "0")}
        </span>
        <p
          className="truncate text-sm font-semibold"
          style={{ color: C.ink }}
          title={title}
        >
          {title}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Type" valueColor={C.ink}>
          {kindLabel}
        </Stat>
        <Stat label="Amount" valueColor={amountColor}>
          {amountStr}
        </Stat>
        <Stat label="Actor" valueColor={actor ? C.ink : C.inkSubtle}>
          {actor ?? "Unknown"}
        </Stat>
        <Stat
          label="Counterparty"
          valueColor={counterparty ? C.ink : C.inkSubtle}
        >
          {counterpartyHref && counterparty ? (
            <Link
              href={counterpartyHref}
              className="inline-flex transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0"
              style={{ color: C.ink }}
            >
              {counterparty}
            </Link>
          ) : (
            counterparty ?? "—"
          )}
        </Stat>
        <Stat label="Time" valueColor={C.inkMuted}>
          {time}
        </Stat>
      </div>
    </div>
  )
}

// ─── Stat (compact label + value) ────────────────────────────────────────────

function Stat({
  label,
  valueColor,
  children,
}: {
  label: string
  valueColor: string
  children: React.ReactNode
}) {
  const C = useC()
  return (
    <div>
      <p
        className="text-[10px] font-medium uppercase tracking-wide"
        style={{ color: C.inkSubtle }}
      >
        {label}
      </p>
      <p
        className={`mt-0.5 truncate text-sm ${NUM}`}
        style={{ color: valueColor }}
      >
        {children}
      </p>
    </div>
  )
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
