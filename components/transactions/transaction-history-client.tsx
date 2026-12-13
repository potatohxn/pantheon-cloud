"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CalendarRange,
  Check,
  Clock3,
  CreditCard,
  Filter,
  Globe,
  History,
  Search,
  UserRound,
  Users,
} from "lucide-react"
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isAfter,
  isBefore,
  isSameDay,
  isSameMonth,
  parse,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns"
import { formatInTimeZone } from "date-fns-tz"
import { PlayerSearchInput } from "@/components/player-search-input"
import { DesignSurface, FlatCard, SilverButton } from "@/components/design/surface"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { TransactionDetailModal } from "@/components/transactions/transaction-detail-modal"
import { TransactionCard } from "@/app/(dashboard)/transactions/transactions-client"
import { NUM, useC } from "@/lib/design/palette"
import { formatAmount } from "@/lib/format-amount"

export type HistoryScope = "DEPOSIT" | "REDEEM"

export type HistoryChoice = {
  id: string
  title: string
  subtitle?: string
  description?: string
}

export type HistoryFilters = {
  from: string
  to: string
  playerId: string | null
  facebookPageId: string | null
  paymentWalletId: string | null
  staffId: string | null
  shift: "all" | "night" | "morning" | "evening"
  status: "all" | "PENDING" | "APPROVED" | "COMPLETED" | "PAID" | "DECLINED" | "CANCELLED" | "REDEPOSIT"
}

export type HistoryRow = {
  id: string
  type: string
  status: string
  isRedeposit: boolean
  amount: number
  playerName: string
  agentUsername: string
  createdAt: string
  occurredAt: string
}

type HistoryOptions = {
  pages: HistoryChoice[]
  wallets: HistoryChoice[]
  staff: HistoryChoice[]
}

type SelectedChoices = {
  player: HistoryChoice | null
  page: HistoryChoice | null
  wallet: HistoryChoice | null
  staff: HistoryChoice | null
}

const DEPOSIT_STATUS_OPTIONS: HistoryChoice[] = [
  {
    id: "COMPLETED",
    title: "Completed",
    subtitle: "Successfully processed",
  },
  {
    id: "REDEPOSIT",
    title: "ReDeposit",
    subtitle: "Deposit without payment wallet",
  },
  {
    id: "CANCELLED",
    title: "Cancelled",
    subtitle: "Cancelled deposits",
  },
]

const REDEEM_STATUS_OPTIONS: HistoryChoice[] = [
  {
    id: "PENDING",
    title: "Pending",
    subtitle: "Awaiting approval",
  },
  {
    id: "APPROVED",
    title: "Approved",
    subtitle: "Approved for processing",
  },
  {
    id: "PAID",
    title: "Paid",
    subtitle: "Successfully processed",
  },
  {
    id: "DECLINED",
    title: "Declined",
    subtitle: "Declined redeems",
  },
]

const SHIFT_OPTIONS: HistoryChoice[] = [
  {
    id: "night",
    title: "Night Shift",
    subtitle: "12:00 AM - 8:00 AM",
  },
  {
    id: "morning",
    title: "Morning Shift",
    subtitle: "8:00 AM - 4:00 PM",
  },
  {
    id: "evening",
    title: "Evening Shift",
    subtitle: "4:00 PM - 12:00 AM",
  },
]

type ActiveModal =
  | "player"
  | "page"
  | "wallet"
  | "staff"
  | "shift"
  | "status"
  | "dates"
  | null

type TransactionHistoryClientProps = {
  scope: HistoryScope
  basePath: string
  searched: boolean
  filters: HistoryFilters
  options: HistoryOptions
  selectedChoices: SelectedChoices
  transactions: HistoryRow[]
  canCancelDeposits: boolean
}

function historyStateKey(
  filters: HistoryFilters,
  selectedChoices: SelectedChoices,
) {
  return JSON.stringify({ filters, selectedChoices })
}

export function TransactionHistoryClient(props: TransactionHistoryClientProps) {
  return (
    <TransactionHistoryClientContent
      key={historyStateKey(props.filters, props.selectedChoices)}
      {...props}
    />
  )
}

function TransactionHistoryClientContent({
  scope,
  basePath,
  searched,
  filters,
  options,
  selectedChoices,
  transactions,
  canCancelDeposits,
}: TransactionHistoryClientProps) {
  const C = useC()
  const router = useRouter()
  const [selectedTransactionId, setSelectedTransactionId] = useState<string | null>(null)
  const [activeModal, setActiveModal] = useState<ActiveModal>(null)
  const [pendingFilters, setPendingFilters] = useState(filters)
  const [pendingChoices, setPendingChoices] = useState(selectedChoices)

  const groups = useMemo(() => groupByDay(transactions), [transactions])
  const amountTotal = useMemo(
    () => transactions.reduce((sum, transaction) => sum + transaction.amount, 0),
    [transactions],
  )
  const title = scope === "DEPOSIT" ? "View All Deposits" : "View All Redeems"
  const subtitle =
    scope === "DEPOSIT"
      ? "Advanced deposit history search with audit filters."
      : "Advanced redeem history search with audit filters."

  function applySearch() {
    const params = new URLSearchParams()
    params.set("searched", "1")
    params.set("from", pendingFilters.from)
    params.set("to", pendingFilters.to)
    if (pendingFilters.playerId) params.set("player", pendingFilters.playerId)
    if (pendingFilters.facebookPageId) params.set("page", pendingFilters.facebookPageId)
    if (pendingFilters.paymentWalletId) params.set("wallet", pendingFilters.paymentWalletId)
    if (pendingFilters.staffId) params.set("staff", pendingFilters.staffId)
    if (pendingFilters.shift !== "all") params.set("shift", pendingFilters.shift)
    if (pendingFilters.status !== "all") params.set("status", pendingFilters.status)
    router.push(`${basePath}?${params.toString()}`)
  }

  function resetSearch() {
    router.push(basePath)
  }

  function setChoice(
    key: keyof SelectedChoices,
    filterKey: "playerId" | "facebookPageId" | "paymentWalletId" | "staffId",
    choice: HistoryChoice | null,
  ) {
    setPendingChoices((current) => ({ ...current, [key]: choice }))
    setPendingFilters((current) => ({ ...current, [filterKey]: choice?.id ?? null }))
  }

  const statusChoice =
    pendingFilters.status === "all"
      ? null
      : (scope === "DEPOSIT" ? DEPOSIT_STATUS_OPTIONS : REDEEM_STATUS_OPTIONS).find(
          (option) => option.id === pendingFilters.status,
        ) ?? null
  const shiftChoice =
    pendingFilters.shift === "all"
      ? null
      : SHIFT_OPTIONS.find((option) => option.id === pendingFilters.shift) ?? null

  return (
    <DesignSurface title={title} subtitle={subtitle}>
      <FlatCard title="Search & Filter" icon={<History className="h-4 w-4" />}>
        <div className="overflow-x-auto pb-1">
          <div className="flex min-w-max items-center gap-1">
            <FilterTrigger
              label={pendingChoices.player?.title ?? "Search Player"}
              active={!!pendingChoices.player}
              onClick={() => setActiveModal("player")}
            />
            <FilterTrigger
              label={pendingChoices.page?.title ?? "Facebook Page"}
              active={!!pendingChoices.page}
              onClick={() => setActiveModal("page")}
            />
            <FilterTrigger
              label={pendingChoices.wallet?.title ?? "Payment Wallet"}
              active={!!pendingChoices.wallet}
              onClick={() => setActiveModal("wallet")}
            />
            <FilterTrigger
              label={pendingChoices.staff?.title ?? "Staff Search"}
              active={!!pendingChoices.staff}
              onClick={() => setActiveModal("staff")}
            />
            <FilterTrigger
              label={shiftChoice?.title ?? "Select Shift"}
              active={!!shiftChoice}
              onClick={() => setActiveModal("shift")}
            />
            <FilterTrigger
              label={statusChoice?.title ?? "Type"}
              active={!!statusChoice}
              onClick={() => setActiveModal("status")}
            />
            <FilterTrigger
              label={formatRangeLabel(pendingFilters.from, pendingFilters.to)}
              active
              onClick={() => setActiveModal("dates")}
            />
            <SilverButton type="button" onClick={applySearch}>
              <Search className="h-3.5 w-3.5" />
              Search
            </SilverButton>
            {searched && (
              <button
                type="button"
                onClick={resetSearch}
                className="rounded-lg border px-3 py-1.5 text-xs font-medium"
                style={{
                  borderColor: C.border,
                  background: C.surface,
                  color: C.inkMuted,
                }}
              >
                New Search
              </button>
            )}
          </div>
        </div>
      </FlatCard>

      <FlatCard
        title={searched ? "History Results" : "Ready To Search"}
        icon={
          scope === "DEPOSIT" ? (
            <ArrowDownToLine className="h-4 w-4" />
          ) : (
            <ArrowUpFromLine className="h-4 w-4" />
          )
        }
      >
        {!searched ? (
          <EmptyState
            icon={<CalendarRange className="h-5 w-5" />}
            title="Choose filters, then search"
            body="This page waits for an explicit search before loading history."
          />
        ) : transactions.length === 0 ? (
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title="No history found"
            body="No transactions matched the selected filters."
          />
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatChip label="Matches" value={String(transactions.length)} />
              <StatChip label="Amount Total" value={formatAmount(amountTotal)} />
              <StatChip label="Days" value={String(groups.length)} />
            </div>

            {groups.map((group) => (
              <section key={group.key} className="space-y-3">
                <div className="flex items-center gap-3">
                  <p className="text-sm font-semibold" style={{ color: C.ink }}>
                    {group.label}
                  </p>
                  <span
                    className="rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide"
                    style={{
                      background: C.sunken,
                      borderColor: C.border,
                      color: C.inkSubtle,
                    }}
                  >
                    {group.items.length} {group.items.length === 1 ? "entry" : "entries"}
                  </span>
                  <div className="h-px flex-1" style={{ background: C.border }} />
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 2xl:grid-cols-8">
                  {group.items.map((transaction) => (
                    <TransactionCard
                      key={transaction.id}
                      t={{
                        id: transaction.id,
                        type: transaction.type,
                        status: transaction.status,
                        isRedeposit: transaction.isRedeposit,
                        amount: transaction.amount,
                        playerName: transaction.playerName,
                        agentUsername: transaction.agentUsername,
                        createdAt: transaction.occurredAt,
                      }}
                      onOpen={() => setSelectedTransactionId(transaction.id)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </FlatCard>

      <PlayerFilterModal
        open={activeModal === "player"}
        selected={pendingChoices.player}
        onClose={() => setActiveModal(null)}
        onApply={(choice) => setChoice("player", "playerId", choice)}
      />
      <SearchChoiceModal
        open={activeModal === "page"}
        title="Facebook Page"
        description="Search and select a Facebook page"
        placeholder="Type at least 3 characters..."
        minLength={3}
        icon={<Globe className="h-4 w-4" />}
        options={options.pages}
        selected={pendingChoices.page}
        onClose={() => setActiveModal(null)}
        onApply={(choice) => setChoice("page", "facebookPageId", choice)}
      />
      <SearchChoiceModal
        open={activeModal === "wallet"}
        title="Payment Wallet"
        description="Search and select a payment wallet"
        placeholder="Type at least 2 characters..."
        minLength={2}
        icon={<CreditCard className="h-4 w-4" />}
        options={options.wallets}
        selected={pendingChoices.wallet}
        onClose={() => setActiveModal(null)}
        onApply={(choice) => setChoice("wallet", "paymentWalletId", choice)}
      />
      <SearchChoiceModal
        open={activeModal === "staff"}
        title="Staff Search"
        description="Search and select a staff member"
        placeholder="Type at least 3 characters..."
        minLength={3}
        icon={<Users className="h-4 w-4" />}
        options={options.staff}
        selected={pendingChoices.staff}
        onClose={() => setActiveModal(null)}
        onApply={(choice) => setChoice("staff", "staffId", choice)}
      />
      <ChoiceCardsModal
        open={activeModal === "shift"}
        title="Select Shift"
        description="Choose a work shift to filter transactions"
        icon={<Clock3 className="h-4 w-4" />}
        options={SHIFT_OPTIONS}
        selected={shiftChoice}
        onClose={() => setActiveModal(null)}
        onApply={(choice) =>
          setPendingFilters((current) => ({
            ...current,
            shift: (choice?.id as HistoryFilters["shift"] | undefined) ?? "all",
          }))
        }
      />
      <ChoiceCardsModal
        open={activeModal === "status"}
        title="Transaction Type"
        description="Filter by transaction status"
        icon={<Filter className="h-4 w-4" />}
        options={scope === "DEPOSIT" ? DEPOSIT_STATUS_OPTIONS : REDEEM_STATUS_OPTIONS}
        selected={statusChoice}
        onClose={() => setActiveModal(null)}
        onApply={(choice) =>
          setPendingFilters((current) => ({
            ...current,
            status: (choice?.id as HistoryFilters["status"] | undefined) ?? "all",
          }))
        }
      />
      <DateRangeFilterModal
        open={activeModal === "dates"}
        from={pendingFilters.from}
        to={pendingFilters.to}
        onClose={() => setActiveModal(null)}
        onApply={(from, to) =>
          setPendingFilters((current) => ({
            ...current,
            from,
            to,
          }))
        }
      />

      <TransactionDetailModal
        transactionId={selectedTransactionId}
        onClose={() => setSelectedTransactionId(null)}
        canCancelDeposits={canCancelDeposits}
      />
    </DesignSurface>
  )
}

function FilterTrigger({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  const C = useC()
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-8 max-w-[180px] items-center gap-1 rounded-md border px-3 text-xs font-medium transition-colors"
      style={{
        background: active ? C.sunken : C.surface,
        borderColor: active ? C.borderStrong : C.border,
        color: active ? C.ink : C.inkMuted,
      }}
      title={label}
    >
      {active && <Check className="h-3 w-3 shrink-0" />}
      <span className="truncate">{label}</span>
    </button>
  )
}

function PlayerFilterModal({
  open,
  selected,
  onClose,
  onApply,
}: {
  open: boolean
  selected: HistoryChoice | null
  onClose: () => void
  onApply: (choice: HistoryChoice | null) => void
}) {
  if (!open) return null

  return (
    <PlayerFilterDialog
      selected={selected}
      onClose={onClose}
      onApply={onApply}
    />
  )
}

function PlayerFilterDialog({
  selected,
  onClose,
  onApply,
}: {
  selected: HistoryChoice | null
  onClose: () => void
  onApply: (choice: HistoryChoice | null) => void
}) {
  const [tempSelected, setTempSelected] = useState(selected)

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="w-[min(520px,calc(100vw-2rem))] max-w-none gap-4 p-5">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <ModalIcon icon={<UserRound className="h-4 w-4" />} />
            <div>
              <DialogTitle>Search Player</DialogTitle>
              <DialogDescription>
                Find players by name, @username, or !gaming username
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <PlayerSearchInput
          scopeAllPages
          clearOnSelect={false}
          resultLayout="inline"
          placeholder="Name, @username, or !gaming..."
          onSelect={(player) =>
            setTempSelected({
              id: player.playerId,
              title: player.playerName,
              subtitle: player.playerUsername ? `@${player.playerUsername}` : undefined,
              description: player.facebookPageName ?? undefined,
            })
          }
        />

        {tempSelected && <SelectedPreview choice={tempSelected} />}

        <ModalActions
          onClear={() => {
            setTempSelected(null)
            onApply(null)
            onClose()
          }}
          onApply={() => {
            onApply(tempSelected)
            onClose()
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function SearchChoiceModal({
  open,
  title,
  description,
  placeholder,
  minLength,
  icon,
  options,
  selected,
  onClose,
  onApply,
}: {
  open: boolean
  title: string
  description: string
  placeholder: string
  minLength: number
  icon: React.ReactNode
  options: HistoryChoice[]
  selected: HistoryChoice | null
  onClose: () => void
  onApply: (choice: HistoryChoice | null) => void
}) {
  if (!open) return null

  return (
    <SearchChoiceDialog
      title={title}
      description={description}
      placeholder={placeholder}
      minLength={minLength}
      icon={icon}
      options={options}
      selected={selected}
      onClose={onClose}
      onApply={onApply}
    />
  )
}

function SearchChoiceDialog({
  title,
  description,
  placeholder,
  minLength,
  icon,
  options,
  selected,
  onClose,
  onApply,
}: {
  title: string
  description: string
  placeholder: string
  minLength: number
  icon: React.ReactNode
  options: HistoryChoice[]
  selected: HistoryChoice | null
  onClose: () => void
  onApply: (choice: HistoryChoice | null) => void
}) {
  const C = useC()
  const [query, setQuery] = useState("")
  const [tempSelected, setTempSelected] = useState(selected)

  const trimmed = query.trim()
  const visibleOptions =
    trimmed.length < minLength
      ? []
      : options.filter((option) =>
          [option.title, option.subtitle, option.description]
            .filter(Boolean)
            .some((value) => value!.toLowerCase().includes(trimmed.toLowerCase())),
        )

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="w-[min(520px,calc(100vw-2rem))] max-w-none gap-4 p-5">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <ModalIcon icon={icon} />
            <div>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>{description}</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="relative">
          <Search
            className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: C.inkSubtle }}
          />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={placeholder}
            className="h-11 w-full rounded-lg border bg-transparent pl-9 pr-3 text-sm outline-none"
            style={{
              background: C.sunken,
              borderColor: C.border,
              color: C.ink,
            }}
          />
        </div>

        {tempSelected && <SelectedPreview choice={tempSelected} />}

        <div className="max-h-56 overflow-y-auto">
          {trimmed.length < minLength ? (
            <ModalHint>Type at least {minLength} characters to search.</ModalHint>
          ) : visibleOptions.length === 0 ? (
            <ModalHint>No matches found.</ModalHint>
          ) : (
            <div className="space-y-2">
              {visibleOptions.map((option) => (
                <ChoiceRow
                  key={option.id}
                  option={option}
                  selected={tempSelected?.id === option.id}
                  onClick={() => setTempSelected(option)}
                />
              ))}
            </div>
          )}
        </div>

        <ModalActions
          onClear={() => {
            setTempSelected(null)
            onApply(null)
            onClose()
          }}
          onApply={() => {
            onApply(tempSelected)
            onClose()
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function ChoiceCardsModal({
  open,
  title,
  description,
  icon,
  options,
  selected,
  onClose,
  onApply,
}: {
  open: boolean
  title: string
  description: string
  icon: React.ReactNode
  options: HistoryChoice[]
  selected: HistoryChoice | null
  onClose: () => void
  onApply: (choice: HistoryChoice | null) => void
}) {
  if (!open) return null

  return (
    <ChoiceCardsDialog
      title={title}
      description={description}
      icon={icon}
      options={options}
      selected={selected}
      onClose={onClose}
      onApply={onApply}
    />
  )
}

function ChoiceCardsDialog({
  title,
  description,
  icon,
  options,
  selected,
  onClose,
  onApply,
}: {
  title: string
  description: string
  icon: React.ReactNode
  options: HistoryChoice[]
  selected: HistoryChoice | null
  onClose: () => void
  onApply: (choice: HistoryChoice | null) => void
}) {
  const [tempSelected, setTempSelected] = useState(selected)

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="w-[min(420px,calc(100vw-2rem))] max-w-none gap-4 p-5">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <ModalIcon icon={icon} />
            <div>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>{description}</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {tempSelected && <SelectedPreview choice={tempSelected} />}

        <div className="space-y-2">
          {options.map((option) => (
            <ChoiceRow
              key={option.id}
              option={option}
              selected={tempSelected?.id === option.id}
              onClick={() => setTempSelected(option)}
            />
          ))}
        </div>

        <ModalActions
          onClear={() => {
            setTempSelected(null)
            onApply(null)
            onClose()
          }}
          onApply={() => {
            onApply(tempSelected)
            onClose()
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function DateRangeFilterModal({
  open,
  from,
  to,
  onClose,
  onApply,
}: {
  open: boolean
  from: string
  to: string
  onClose: () => void
  onApply: (from: string, to: string) => void
}) {
  if (!open) return null

  return (
    <DateRangeFilterDialog
      from={from}
      to={to}
      onClose={onClose}
      onApply={onApply}
    />
  )
}

function DateRangeFilterDialog({
  from,
  to,
  onClose,
  onApply,
}: {
  from: string
  to: string
  onClose: () => void
  onApply: (from: string, to: string) => void
}) {
  const C = useC()
  const initialFrom = parseYmd(from)
  const initialTo = parseYmd(to)
  const [draftFrom, setDraftFrom] = useState<Date | null>(initialFrom)
  const [draftTo, setDraftTo] = useState<Date | null>(initialTo)
  const [hovered, setHovered] = useState<Date | null>(null)
  const [viewMonth, setViewMonth] = useState(startOfMonth(initialFrom))

  const gridDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(viewMonth), { weekStartsOn: 0 })
    const end = endOfWeek(endOfMonth(viewMonth), { weekStartsOn: 0 })
    return eachDayOfInterval({ start, end })
  }, [viewMonth])

  const rangeBounds = useMemo<{ from: Date; to: Date } | null>(() => {
    if (draftFrom && draftTo) return { from: draftFrom, to: draftTo }
    if (draftFrom && hovered) {
      return isBefore(hovered, draftFrom)
        ? { from: hovered, to: draftFrom }
        : { from: draftFrom, to: hovered }
    }
    return null
  }, [draftFrom, draftTo, hovered])

  function handleDayClick(day: Date) {
    if (!draftFrom || draftTo) {
      setDraftFrom(day)
      setDraftTo(null)
      return
    }
    if (isBefore(day, draftFrom)) {
      setDraftTo(draftFrom)
      setDraftFrom(day)
    } else {
      setDraftTo(day)
    }
  }

  function isInRange(day: Date) {
    if (!rangeBounds) return false
    return !isBefore(day, rangeBounds.from) && !isAfter(day, rangeBounds.to)
  }

  function isEndpoint(day: Date) {
    return Boolean(
      rangeBounds &&
        (isSameDay(day, rangeBounds.from) || isSameDay(day, rangeBounds.to)),
    )
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="w-[min(420px,calc(100vw-2rem))] max-w-none gap-4 p-5">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <ModalIcon icon={<CalendarRange className="h-4 w-4" />} />
            <div>
              <DialogTitle>Select Date Range</DialogTitle>
              <DialogDescription>Choose a date or date range</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <SelectedPreview
          choice={{
            id: "range",
            title: formatRangeLabel(
              draftFrom ? formatLocalYmd(draftFrom) : from,
              draftTo ? formatLocalYmd(draftTo) : to,
            ),
          }}
        />

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setViewMonth((month) => subMonths(month, 1))}
              className="rounded-lg border px-2 py-1 text-sm"
              style={{ borderColor: C.border, color: C.inkMuted }}
            >
              ‹
            </button>
            <p className="text-sm font-semibold" style={{ color: C.ink }}>
              {format(viewMonth, "MMMM yyyy")}
            </p>
            <button
              type="button"
              onClick={() => setViewMonth((month) => addMonths(month, 1))}
              className="rounded-lg border px-2 py-1 text-sm"
              style={{ borderColor: C.border, color: C.inkMuted }}
            >
              ›
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => (
              <div
                key={day}
                className="flex h-7 items-center justify-center text-[10px] font-medium uppercase tracking-wide"
                style={{ color: C.inkSubtle }}
              >
                {day}
              </div>
            ))}
            {gridDays.map((day) => {
              const outsideMonth = !isSameMonth(day, viewMonth)
              const inRange = isInRange(day)
              const endpoint = isEndpoint(day)
              const future = isAfter(startOfDay(day), startOfDay(new Date()))
              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  disabled={future}
                  onMouseEnter={() => setHovered(day)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => handleDayClick(day)}
                  className="flex h-9 items-center justify-center rounded-md text-sm disabled:cursor-not-allowed disabled:opacity-30"
                  style={{
                    color: outsideMonth ? C.inkSubtle : endpoint ? C.page : C.ink,
                    background: endpoint ? C.ink : inRange ? C.sunken : "transparent",
                  }}
                >
                  {format(day, "d")}
                </button>
              )
            })}
          </div>
        </div>

        <ModalActions
          onClear={() => {
            const today = formatLocalYmd(new Date())
            onApply(today, today)
            onClose()
          }}
          onApply={() => {
            if (!draftFrom || !draftTo) return
            onApply(formatLocalYmd(draftFrom), formatLocalYmd(draftTo))
            onClose()
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function ModalIcon({ icon }: { icon: React.ReactNode }) {
  const C = useC()
  return (
    <div
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border"
      style={{ background: C.sunken, borderColor: C.border, color: C.inkMuted }}
    >
      {icon}
    </div>
  )
}

function SelectedPreview({ choice }: { choice: HistoryChoice }) {
  const C = useC()
  return (
    <div
      className="rounded-lg border p-3"
      style={{ background: C.sunken, borderColor: C.border }}
    >
      <p className="text-xs" style={{ color: C.inkSubtle }}>
        Selected:
      </p>
      <p className="mt-1 text-sm font-medium" style={{ color: C.ink }}>
        {choice.title}
      </p>
      {choice.subtitle && (
        <p className="text-xs" style={{ color: C.inkMuted }}>
          {choice.subtitle}
        </p>
      )}
    </div>
  )
}

function ChoiceRow({
  option,
  selected,
  onClick,
}: {
  option: HistoryChoice
  selected: boolean
  onClick: () => void
}) {
  const C = useC()
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors"
      style={{
        background: selected ? C.sunken : C.surface,
        borderColor: selected ? C.borderStrong : C.border,
      }}
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium" style={{ color: C.ink }}>
          {option.title}
        </p>
        {option.subtitle && (
          <p className="truncate text-xs" style={{ color: C.inkMuted }}>
            {option.subtitle}
          </p>
        )}
      </div>
      {selected && <Check className="h-4 w-4 shrink-0" style={{ color: C.ink }} />}
    </button>
  )
}

function ModalHint({ children }: { children: React.ReactNode }) {
  const C = useC()
  return (
    <div
      className="flex items-center justify-center py-6 text-sm"
      style={{ color: C.inkMuted }}
    >
      {children}
    </div>
  )
}

function ModalActions({
  onClear,
  onApply,
}: {
  onClear: () => void
  onApply: () => void
}) {
  const C = useC()
  return (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={onClear}
        className="flex-1 rounded-lg border px-3 py-2 text-sm font-medium"
        style={{ background: C.surface, borderColor: C.border, color: C.inkMuted }}
      >
        Clear
      </button>
      <SilverButton type="button" onClick={onApply} className="flex-1 py-2 text-sm">
        Apply
      </SilverButton>
    </div>
  )
}

function EmptyState({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode
  title: string
  body: string
}) {
  const C = useC()
  return (
    <div
      className="flex min-h-56 flex-col items-center justify-center rounded-lg border border-dashed px-4 text-center"
      style={{ borderColor: C.border }}
    >
      <div
        className="mb-3 flex h-10 w-10 items-center justify-center rounded-full"
        style={{ background: C.sunken, color: C.inkMuted }}
      >
        {icon}
      </div>
      <p className="text-sm font-semibold" style={{ color: C.ink }}>
        {title}
      </p>
      <p className="mt-1 max-w-md text-sm" style={{ color: C.inkMuted }}>
        {body}
      </p>
    </div>
  )
}

function StatChip({
  label,
  value,
}: {
  label: string
  value: string
}) {
  const C = useC()
  return (
    <div
      className="rounded-lg border px-3 py-2"
      style={{ background: C.sunken, borderColor: C.border }}
    >
      <p className="text-[10px] font-medium uppercase tracking-wide" style={{ color: C.inkSubtle }}>
        {label}
      </p>
      <p className={`mt-0.5 text-sm ${NUM}`} style={{ color: C.ink }}>
        {value}
      </p>
    </div>
  )
}

function parseYmd(value: string) {
  return parse(value, "yyyy-MM-dd", new Date())
}

function formatLocalYmd(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function formatRangeLabel(from: string, to: string) {
  const fromDate = parseYmd(from)
  const toDate = parseYmd(to)
  if (isSameDay(fromDate, toDate)) return format(fromDate, "MMM d, yyyy")
  if (fromDate.getFullYear() === toDate.getFullYear()) {
    return `${format(fromDate, "MMM d")} - ${format(toDate, "MMM d, yyyy")}`
  }
  return `${format(fromDate, "MMM d, yyyy")} - ${format(toDate, "MMM d, yyyy")}`
}

function groupByDay(transactions: HistoryRow[]) {
  const today = formatInTimeZone(new Date(), "Asia/Dhaka", "yyyy-MM-dd")
  const yesterday = formatInTimeZone(
    new Date(Date.now() - 24 * 60 * 60 * 1000),
    "Asia/Dhaka",
    "yyyy-MM-dd",
  )
  const groups = new Map<string, HistoryRow[]>()

  transactions.forEach((transaction) => {
    const key = formatInTimeZone(
      new Date(transaction.occurredAt),
      "Asia/Dhaka",
      "yyyy-MM-dd",
    )
    const existing = groups.get(key) ?? []
    existing.push(transaction)
    groups.set(key, existing)
  })

  return Array.from(groups.entries()).map(([key, items]) => ({
    key,
    label:
      key === today
        ? "Today"
        : key === yesterday
          ? "Yesterday"
          : formatInTimeZone(new Date(items[0].occurredAt), "Asia/Dhaka", "EEEE, MMMM d, yyyy"),
    items,
  }))
}
