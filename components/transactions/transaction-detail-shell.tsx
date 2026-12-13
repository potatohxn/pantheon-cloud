"use client"

import Link from "next/link"
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react"
import { ExternalLink, X } from "lucide-react"
import { formatInTimeZone } from "date-fns-tz"
import { NUM, useC } from "@/lib/design/palette"
import { formatAmount } from "@/lib/format-amount"

type DateValue = Date | string

export type TransactionDetailData = {
  id: string
  type: string
  status: string
  amount: number
  finalAmount: number
  isRedeposit: boolean
  notes: string | null
  createdAt: DateValue
  approvedAt: DateValue | null
  redeemCompletedAt: DateValue | null
  declinedAt: DateValue | null
  cancelledAt: DateValue | null
  playerGamingUsername: string | null
  player: {
    id: string
    name: string
    username: string | null
  }
  facebookPage: { name: string } | null
  game: { name: string } | null
  paymentPlatform: {
    id: string
    name: string
    parent: { name: string } | null
  } | null
  createdBy: { username: string } | null
  processedBy: { username: string } | null
  pendingLock: { user: { username: string } } | null
  approvedLock: { user: { username: string } } | null
  events: Array<{
    id: string
    type: string
    note: string
    previousFinalAmount: number | null
    newFinalAmount: number | null
    createdAt: DateValue
    actor: { username: string }
  }>
}

export function TransactionModalFrame({
  onClose,
  closeDisabled,
  wide,
  compact,
  children,
}: {
  onClose: () => void
  closeDisabled?: boolean
  wide?: boolean
  compact?: boolean
  children: React.ReactNode
}) {
  const C = useC()

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/55 p-2 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !closeDisabled) onClose()
      }}
    >
      <div
        className={`flex max-h-[calc(100dvh-1rem)] w-full flex-col overflow-hidden rounded-xl border sm:max-h-[90vh] ${
          wide
            ? "max-w-[1132px] lg:w-[min(1132px,calc(100vw-2rem))]"
            : compact
              ? "max-w-[512px] lg:w-[min(512px,calc(100vw-2rem))]"
            : "max-w-[812px] lg:w-[min(812px,calc(100vw-2rem))]"
        }`}
        style={{
          background: C.surface,
          borderColor: C.border,
          boxShadow: C.tooltipShadow,
        }}
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}

export function TransactionModalHeader({
  title,
  onClose,
  closeDisabled,
  headerActions,
}: {
  title: string
  onClose: () => void
  closeDisabled?: boolean
  headerActions?: React.ReactNode
}) {
  const C = useC()

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-5"
      style={{ borderColor: C.border }}
    >
      <div className="flex min-w-0 items-center gap-2">
        <p className="text-sm font-semibold" style={{ color: C.ink }}>
          {title}
        </p>
      </div>

      <div className="flex items-center gap-2">
        {headerActions}
        <button
          type="button"
          aria-label="Close transaction modal"
          disabled={closeDisabled}
          onClick={onClose}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border disabled:cursor-not-allowed disabled:opacity-50"
          style={{
            background: C.sunken,
            borderColor: C.border,
            color: C.inkMuted,
          }}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

export function TransactionModalFooter({
  children,
}: {
  children: React.ReactNode
}) {
  const C = useC()

  return (
    <div
      className="flex flex-col gap-2 border-t px-4 py-3 sm:flex-row sm:px-5 [&>*]:flex-1 [&_button]:w-full"
      style={{ borderColor: C.border, background: C.sunken }}
    >
      {children}
    </div>
  )
}

export function TransactionDetailShell({
  detail,
  onClose,
  closeDisabled,
  children,
  actionPanel,
  headerActions,
}: {
  detail: TransactionDetailData
  onClose: () => void
  closeDisabled?: boolean
  children?: React.ReactNode
  actionPanel?: React.ReactNode
  headerActions?: React.ReactNode
}) {
  const isDeposit = detail.type === "DEPOSIT"
  const showPlatform = (isDeposit && !detail.isRedeposit) || detail.status === "PAID"
  const lockedBy = isDeposit
    ? null
    : detail.status === "PENDING"
      ? detail.pendingLock?.user.username ?? "None"
      : detail.status === "APPROVED"
        ? detail.approvedLock?.user.username ?? "None"
        : "None"
  const centerBoxesRef = useRef<HTMLDivElement>(null)
  const [centerBoxesHeight, setCenterBoxesHeight] = useState<number>()
  const [centerBoxesWidth, setCenterBoxesWidth] = useState<number>()
  const hasActionPanel = !!actionPanel

  useLayoutEffect(() => {
    const boxes = centerBoxesRef.current
    if (!boxes) return

    const updateSize = () => {
      const rect = boxes.getBoundingClientRect()
      setCenterBoxesHeight(rect.height)
      setCenterBoxesWidth(rect.width)
    }
    updateSize()

    const observer = new ResizeObserver(updateSize)
    observer.observe(boxes)
    return () => observer.disconnect()
  }, [])

  return (
    <TransactionModalFrame
      onClose={onClose}
      closeDisabled={closeDisabled}
      wide={hasActionPanel}
    >
      <TransactionModalHeader
        title={isDeposit ? "Deposit Details" : "Redeem Details"}
        onClose={onClose}
        closeDisabled={closeDisabled}
        headerActions={headerActions}
      />

      <div
        className={`grid min-h-0 flex-1 overflow-y-auto lg:mx-auto lg:h-[var(--center-pane-height)] lg:w-fit lg:max-h-none lg:overflow-hidden ${
          hasActionPanel
            ? "lg:grid-cols-[var(--side-pane-width)_var(--center-pane-width)_var(--side-pane-width)]"
            : "lg:grid-cols-[var(--center-pane-width)_var(--side-pane-width)]"
        }`}
        style={
          centerBoxesHeight && centerBoxesWidth
            ? ({
                "--center-pane-height": `${centerBoxesHeight}px`,
                "--center-pane-width": `${centerBoxesWidth}px`,
                "--side-pane-width": "320px",
              } as CSSProperties)
            : undefined
        }
      >
        {hasActionPanel && <ActionAside>{actionPanel}</ActionAside>}

        <div className="min-h-0 overflow-y-auto">
          <div
            ref={centerBoxesRef}
            className="grid gap-3 p-5 sm:grid-cols-[repeat(2,minmax(0,220px))] lg:w-fit lg:justify-start"
          >
            <TransactionSnapshotField
              label="Player Name"
              value={
                <TransactionSnapshotLink href={`/playerbase/${detail.player.id}`}>
                  {detail.player.name}
                </TransactionSnapshotLink>
              }
            />
            <TransactionSnapshotField
              label="Player Username"
              value={detail.player.username ? `@${detail.player.username}` : "—"}
            />
            <TransactionSnapshotField
              label="Amount"
              value={formatAmount(detail.finalAmount)}
              valueClassName={NUM}
            />
            {detail.amount !== detail.finalAmount && (
              <TransactionSnapshotField
                label="Original Amount"
                value={formatAmount(detail.amount)}
                valueClassName={NUM}
              />
            )}
            {isDeposit && (
              <TransactionSnapshotField
                label="Deposit Type"
                value={detail.isRedeposit ? "ReDeposit" : "Deposit"}
              />
            )}
            <TransactionSnapshotField
              label="Facebook Page Name"
              value={detail.facebookPage?.name ?? "—"}
            />
            <TransactionSnapshotField label="Game Name" value={detail.game?.name ?? "—"} />
            {showPlatform && (
              <>
                <TransactionSnapshotField
                  label="Payment Service"
                  value={detail.paymentPlatform?.parent?.name ?? "—"}
                />
                <TransactionSnapshotField
                  label="Payment Wallet"
                  value={
                    detail.paymentPlatform ? (
                      <TransactionSnapshotLink href={`/wallets/${detail.paymentPlatform.id}`}>
                        {detail.paymentPlatform.name}
                      </TransactionSnapshotLink>
                    ) : (
                      "—"
                    )
                  }
                />
              </>
            )}
            <TransactionSnapshotField label="Created Time" value={formatDate(detail.createdAt)} />
            <TransactionSnapshotField
              label="Player Gaming Username"
              value={
                detail.playerGamingUsername ? `@${detail.playerGamingUsername}` : "—"
              }
            />
            <TransactionSnapshotField
              label="Created By Agent Name"
              value={detail.createdBy?.username ?? "—"}
            />
            {!isDeposit && <TransactionSnapshotField label="Locked By" value={lockedBy} />}
          </div>

          {children && <div className="px-5 pb-5">{children}</div>}
        </div>

        <TimelineAside events={detail.events} />
      </div>
    </TransactionModalFrame>
  )
}

export function TransactionSnapshotLink({
  href,
  children,
}: {
  href: string
  children: React.ReactNode
}) {
  const C = useC()

  return (
    <Link
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex max-w-full items-center gap-1.5 truncate hover:underline"
      style={{ color: C.ink }}
    >
      <span className="truncate">{children}</span>
      <ExternalLink className="h-3 w-3 shrink-0" style={{ color: C.inkSubtle }} />
    </Link>
  )
}

function TimelineAside({
  events,
}: {
  events: TransactionDetailData["events"]
}) {
  const C = useC()

  return (
    <aside
      className="min-h-0 overflow-hidden border-t p-5 lg:h-[var(--center-pane-height)] lg:border-l lg:border-t-0"
      style={{
        background: C.sunken,
        borderColor: C.border,
      }}
    >
      <div className="h-full overflow-y-auto pr-1">
        <TimelinePanel events={events} />
      </div>
    </aside>
  )
}

function ActionAside({ children }: { children: React.ReactNode }) {
  const C = useC()

  return (
    <aside
      className="min-h-0 overflow-hidden border-t p-5 lg:h-[var(--center-pane-height)] lg:border-r lg:border-t-0"
      style={{
        background: C.surface,
        borderColor: C.border,
      }}
    >
      <div className="h-full overflow-y-auto pr-1">{children}</div>
    </aside>
  )
}

export function TransactionSnapshotField({
  label,
  value,
  valueClassName,
  valueColor,
}: {
  label: string
  value: React.ReactNode
  valueClassName?: string
  valueColor?: string
}) {
  const C = useC()

  return (
    <div
      className="min-h-[68px] rounded-lg border px-4 py-3"
      style={{
        background: C.sunken,
        borderColor: C.border,
      }}
    >
      <p className="text-[11px] font-medium leading-4" style={{ color: C.inkSubtle }}>
        {label}
      </p>
      <p
        className={`mt-1 truncate text-sm font-medium leading-5 ${valueClassName ?? ""}`}
        style={{ color: valueColor ?? C.ink }}
      >
        {value}
      </p>
    </div>
  )
}

function TimelinePanel({
  events,
}: {
  events: TransactionDetailData["events"]
}) {
  const C = useC()
  const displayEvents = mergeApprovalAmountChanges(events)

  return (
    <section className="w-full space-y-2 lg:w-[280px]">
      <p className="text-xs font-semibold" style={{ color: C.ink }}>
        Timeline
      </p>
      {displayEvents.length === 0 ? (
        <p className="text-xs" style={{ color: C.inkSubtle }}>
          No timeline events recorded.
        </p>
      ) : (
        <div className="space-y-3">
          {displayEvents.map((event) => (
            <div key={event.id} className="relative pl-5">
              <span
                className="absolute left-0 top-4 h-2 w-2 rounded-full"
                style={{ background: C.inkSubtle }}
              />
              <div
                className="w-full rounded-lg border p-3 lg:w-[260px]"
                style={{
                  background: C.surface,
                  borderColor: C.border,
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-xs font-semibold" style={{ color: C.ink }}>
                    {eventLabel(event.type)}
                  </p>
                  <p className="text-[10px]" style={{ color: C.inkSubtle }}>
                    {formatDate(event.createdAt)}
                  </p>
                </div>
                {event.note && (
                  <p className="mt-2 text-[11px] leading-5" style={{ color: C.inkMuted }}>
                    {eventDisplayNote(event)}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function eventLabel(type: string) {
  switch (type) {
    case "DEPOSIT_CREATED":
      return "Deposit Created"
    case "DEPOSIT_CANCELLED":
      return "Deposit Cancelled"
    case "REDEEM_CREATED":
      return "Redeem Created"
    case "REDEEM_NOTE_ADDED":
      return "Redeem Note Added"
    case "REDEEM_AMOUNT_CHANGED":
      return "Redeem Amount Changed"
    case "REDEEM_APPROVED":
      return "Redeem Approved"
    case "REDEEM_PAID":
      return "Redeem Paid"
    case "REDEEM_DECLINED":
      return "Redeem Declined"
    case "REDEEM_REVERSED_TO_PENDING":
    case "REDEEM_REVERSED_TO_APPROVED":
      return "Redeem Reversed"
    default:
      return type
        .toLowerCase()
        .split("_")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ")
  }
}

function eventDisplayNote(event: TransactionDetailData["events"][number]) {
  if (
    event.type === "REDEEM_REVERSED_TO_PENDING" ||
    event.type === "REDEEM_REVERSED_TO_APPROVED"
  ) {
    const target =
      event.type === "REDEEM_REVERSED_TO_PENDING" ? "pending" : "approved"
    const reason = event.note.match(/Reason:\s*(.+)$/i)?.[1]?.trim()
    return `Redeem reversed to "${target}" by "${event.actor.username}".${
      reason ? ` Reason: ${reason}` : ""
    }`
  }

  return event.note
}

function mergeApprovalAmountChanges(events: TransactionDetailData["events"]) {
  const merged: TransactionDetailData["events"] = []

  for (let index = 0; index < events.length; index += 1) {
    const event = events[index]
    const nextEvent = events[index + 1]

    if (
      event.type === "REDEEM_AMOUNT_CHANGED" &&
      nextEvent?.type === "REDEEM_APPROVED" &&
      event.actor.username === nextEvent.actor.username
    ) {
      const previousAmount = event.previousFinalAmount
      const newAmount = event.newFinalAmount
      const approvalNote = nextEvent.note.match(/Note:\s*(.+)$/i)?.[1]?.trim()

      merged.push({
        ...nextEvent,
        previousFinalAmount: previousAmount,
        newFinalAmount: newAmount,
        note:
          previousAmount !== null && newAmount !== null
            ? `Redeem approved and amount adjusted from ${formatAmount(
                previousAmount,
              )} to ${formatAmount(newAmount)} by "${nextEvent.actor.username}".${
                approvalNote ? ` Note: ${approvalNote}` : ""
              }`
            : nextEvent.note,
      })
      index += 1
      continue
    }

    merged.push(event)
  }

  return merged
}

function formatDate(value: DateValue) {
  return formatInTimeZone(value, "Asia/Dhaka", "d MMM, h:mm a")
}
