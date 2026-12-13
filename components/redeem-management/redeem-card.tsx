"use client"

import { memo } from "react"
import {
  Check,
  CheckCircle,
  Eye,
  Loader2,
  Lock,
  ShieldX,
  Undo2,
  Unlock,
  X,
} from "lucide-react"
import { formatDistanceToNowStrict } from "date-fns"
import { SilverButton } from "@/components/design/surface"
import { NUM, useC } from "@/lib/design/palette"
import { formatAmount } from "@/lib/format-amount"
import type {
  QueueKind,
  RedeemRow,
} from "@/app/(dashboard)/transactions/redeem/redeems-client"
import type { Panel } from "@/app/(dashboard)/transactions/redeem/redeem-detail-modal"

type Props = {
  redeem: RedeemRow
  queue: QueueKind
  isOwnLock: boolean
  lockedByOther: boolean
  canForceUnlock: boolean
  processingLockId: string | null
  canApprove: boolean
  canPay: boolean
  canDecline: boolean
  canReverse: boolean
  onOpen: (redeemId: string, panel?: Panel) => void
  onLockToggle: (redeem: RedeemRow) => void
}

export const RedeemCard = memo(function RedeemCard({
  redeem,
  queue,
  isOwnLock,
  lockedByOther,
  canForceUnlock,
  processingLockId,
  canApprove,
  canPay,
  canDecline,
  canReverse,
  onOpen,
  onLockToggle,
}: Props) {
  const C = useC()
  const isLocked = !!redeem.lockUserId

  const cardStyle = {
    background: lockedByOther ? C.sunken : C.surface,
    borderColor: lockedByOther || isOwnLock ? C.borderStrong : C.border,
    boxShadow: C.cardShadow,
  }

  const queueAge =
    queue === "approved"
      ? relativeTime(redeem.approvedAt ?? redeem.createdAt)
      : queue === "completed"
        ? relativeTime(redeem.paidAt ?? redeem.createdAt)
        : relativeTime(redeem.createdAt)

  return (
    <article
      className="relative overflow-hidden rounded-xl border p-3 transition-transform hover:-translate-y-px"
      style={cardStyle}
    >
        {(isOwnLock || lockedByOther) && (
          <span
            aria-hidden="true"
            className="absolute bottom-0 left-0 top-0 w-1"
            style={{ background: isOwnLock ? C.ink : C.inkSubtle }}
          />
        )}
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-center">
          <div className="flex min-w-0 flex-wrap items-center gap-y-1 text-xs">
            <span className="truncate text-sm font-medium" style={{ color: C.ink }}>
              {redeem.playerName}
            </span>
            <span
              className={isOwnLock || lockedByOther ? "ml-5" : "ml-6"}
              style={{ color: C.inkMuted }}
            >
              {redeem.pageName ?? "No page"}
            </span>
            <span className="mx-2" aria-hidden="true" style={{ color: C.inkSubtle }}>
              -
            </span>
            <span style={{ color: C.inkMuted }}>{redeem.gameName ?? "No game"}</span>
            <span className="mx-2" aria-hidden="true" style={{ color: C.inkSubtle }}>
              -
            </span>
            <span style={{ color: C.inkMuted }}>{queueAge}</span>
            {queue === "completed" && redeem.platformName && (
              <>
                <span className="mx-2" aria-hidden="true" style={{ color: C.inkSubtle }}>
                  -
                </span>
                <span style={{ color: C.inkMuted }}>{redeem.platformName}</span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1 md:justify-self-end">
            <IconButton
              label="View payout"
              onClick={() => onOpen(redeem.id)}
            >
              <Eye className="h-3 w-3" />
            </IconButton>
            {queue === "pending" && (
              <IconButton
                label="Approve payout"
                disabled={!isOwnLock || !canApprove}
                onClick={() => onOpen(redeem.id, "approve")}
              >
                <Check className="h-3 w-3" />
              </IconButton>
            )}
            {queue === "approved" && (
              <IconButton
                label="Mark payout paid"
                disabled={!isOwnLock || !canPay}
                onClick={() => onOpen(redeem.id, "pay")}
              >
                <CheckCircle className="h-3 w-3" />
              </IconButton>
            )}
            {queue !== "completed" && (
              <IconButton
                label="Decline payout"
                disabled={!isOwnLock || !canDecline}
                onClick={() => onOpen(redeem.id, "decline")}
              >
                <X className="h-3 w-3" />
              </IconButton>
            )}
            {queue === "approved" && (
              <IconButton
                label="Reverse payout to pending"
                disabled={!isOwnLock || !canReverse}
                onClick={() => onOpen(redeem.id, "reverse")}
              >
                <Undo2 className="h-3 w-3" />
              </IconButton>
            )}
            {queue === "completed" ? (
              <IconButton
                label="Reverse payout"
                disabled={!canReverse}
                onClick={() => onOpen(redeem.id, "reverse")}
              >
                <Undo2 className="h-3 w-3" />
              </IconButton>
            ) : (
              <LockButton
                redeem={redeem}
                processingLockId={processingLockId}
                isLocked={isLocked}
                isOwnLock={isOwnLock}
                canForceUnlock={canForceUnlock}
                onLockToggle={onLockToggle}
              />
            )}
          </div>

          <p className={`min-w-10 text-right text-sm ${NUM}`} style={{ color: C.neg }}>
            {formatAmount(redeem.amount)}
          </p>
        </div>
    </article>
  )
})

function relativeTime(date: Date) {
  return formatDistanceToNowStrict(date, { addSuffix: true })
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <SilverButton
      aria-label={label}
      title={label}
      className="px-2"
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation()
        onClick()
      }}
    >
      {children}
    </SilverButton>
  )
}

function LockButton({
  redeem,
  processingLockId,
  isLocked,
  isOwnLock,
  canForceUnlock,
  onLockToggle,
}: {
  redeem: RedeemRow
  processingLockId: string | null
  isLocked: boolean
  isOwnLock: boolean
  canForceUnlock: boolean
  onLockToggle: (redeem: RedeemRow) => void
}) {
  const disabled =
    processingLockId === redeem.id || (!!redeem.lockUserId && !isOwnLock && !canForceUnlock)
  const label = !isLocked
    ? "Lock payout"
    : isOwnLock
      ? "Unlock payout"
      : canForceUnlock
        ? "Force unlock payout"
        : `Locked by ${redeem.lockHolder ?? "another user"}`

  return (
    <IconButton
      label={label}
      disabled={disabled}
      onClick={() => onLockToggle(redeem)}
    >
      {processingLockId === redeem.id ? (
        <Loader2 className="h-3 w-3 animate-spin" />
      ) : !isLocked ? (
        <Lock className="h-3 w-3" />
      ) : isOwnLock ? (
        <Unlock className="h-3 w-3" />
      ) : canForceUnlock ? (
        <ShieldX className="h-3 w-3" />
      ) : (
        <Lock className="h-3 w-3" />
      )}
    </IconButton>
  )
}
