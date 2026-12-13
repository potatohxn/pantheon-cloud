"use client"

import { useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { CircleX, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { useC } from "@/lib/design/palette"
import { getTransactionDetail } from "@/app/(dashboard)/transactions/actions"
import { cancelDeposit } from "@/app/(dashboard)/transactions/deposit/actions"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  TransactionDetailShell,
  TransactionModalFrame,
  type TransactionDetailData,
} from "./transaction-detail-shell"

export function TransactionDetailModal({
  transactionId,
  onClose,
  canCancelDeposits = false,
  onChanged,
}: TransactionDetailModalProps) {
  if (!transactionId) return null

  return (
    <TransactionDetailModalContent
      key={transactionId}
      transactionId={transactionId}
      onClose={onClose}
      canCancelDeposits={canCancelDeposits}
      onChanged={onChanged}
    />
  )
}

type TransactionDetailModalProps = {
  transactionId: string | null
  onClose: () => void
  canCancelDeposits?: boolean
  // Called after a mutation (e.g. a cancel) so callers holding the list in
  // client state can resync. Server-rendered callers can rely on router.refresh.
  onChanged?: () => void
}

function TransactionDetailModalContent({
  transactionId,
  onClose,
  canCancelDeposits,
  onChanged,
}: {
  transactionId: string
  onClose: () => void
  canCancelDeposits: boolean
  onChanged?: () => void
}) {
  const C = useC()
  const router = useRouter()
  const [detail, setDetail] = useState<TransactionDetailData | null>(null)
  const [loading, setLoading] = useState(true)
  const [panel, setPanel] = useState<"main" | "cancel">("main")
  const [reason, setReason] = useState("")
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    let cancelled = false

    ;(async () => {
      const nextDetail = await getTransactionDetail(transactionId)
      if (cancelled) return
      setDetail(nextDetail)
      setLoading(false)
    })()

    return () => {
      cancelled = true
    }
  }, [transactionId])

  if (loading || !detail) {
    return (
      <TransactionModalFrame onClose={onClose} closeDisabled={isPending}>
        <div className="flex min-h-72 items-center justify-center">
          {loading ? (
            <Loader2 className="h-5 w-5 animate-spin" style={{ color: C.inkMuted }} />
          ) : (
            <p className="text-sm" style={{ color: C.inkMuted }}>
              Transaction not found.
            </p>
          )}
        </div>
      </TransactionModalFrame>
    )
  }

  const canCancelThisDeposit =
    canCancelDeposits && detail.type === "DEPOSIT" && detail.status === "COMPLETED"
  const actionPanel =
    panel === "cancel" && canCancelThisDeposit ? (
      <CancelDepositActionRail
        reason={reason}
        onReasonChange={setReason}
        onConfirm={() => {
          if (!transactionId) return
          startTransition(async () => {
            const result = await cancelDeposit(transactionId, reason)
            if ("error" in result) {
              toast.error(result.error)
              return
            }
            toast.success("Deposit cancelled")
            onChanged?.()
            router.refresh()
            onClose()
          })
        }}
        disabled={isPending}
      />
    ) : undefined
  const headerActions = canCancelThisDeposit ? (
    <HeaderIconActionButton
      label="Cancel deposit"
      onClick={() => setPanel("cancel")}
      disabled={isPending}
    >
      <CircleX className="h-4 w-4" />
    </HeaderIconActionButton>
  ) : undefined

  return (
    <TransactionDetailShell
      detail={detail}
      onClose={onClose}
      closeDisabled={isPending}
      actionPanel={actionPanel}
      headerActions={headerActions}
    />
  )
}

function HeaderIconActionButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string
  onClick: () => void
  disabled: boolean
  children: React.ReactNode
}) {
  const C = useC()

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border disabled:cursor-not-allowed disabled:opacity-50"
      style={{
        background: C.sunken,
        borderColor: C.border,
        color: C.inkMuted,
      }}
    >
      {children}
    </button>
  )
}

function CancelDepositActionRail({
  reason,
  onReasonChange,
  onConfirm,
  disabled,
}: {
  reason: string
  onReasonChange: (value: string) => void
  onConfirm: () => void
  disabled: boolean
}) {
  return (
    <CompactActionRail title="Cancel Deposit">
      <RailCard>
        <NoteField
          label="Cancellation reason"
          value={reason}
          onChange={onReasonChange}
          min={5}
          rows={2}
        />
      </RailCard>
      <Button
        variant="destructive"
        onClick={onConfirm}
        disabled={disabled || reason.trim().length < 5}
        className="w-full"
      >
        {disabled ? "Cancelling..." : "Confirm Cancel"}
      </Button>
    </CompactActionRail>
  )
}

function CompactActionRail({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  const C = useC()

  return (
    <div className="mx-auto flex w-full max-w-[260px] flex-col items-center">
      <div className="w-full pb-3 text-left">
        <p className="text-xs font-semibold" style={{ color: C.ink }}>
          {title}
        </p>
      </div>
      <div className="w-full space-y-3 text-left">{children}</div>
    </div>
  )
}

function RailCard({ children }: { children: React.ReactNode }) {
  const C = useC()

  return (
    <div className="relative pl-5">
      <span
        className="absolute left-0 top-4 h-2 w-2 rounded-full"
        style={{ background: C.inkSubtle }}
      />
      <div
        className="rounded-lg border p-3"
        style={{
          background: C.surface,
          borderColor: C.border,
        }}
      >
        {children}
      </div>
    </div>
  )
}

function NoteField({
  label,
  value,
  onChange,
  min,
  rows = 3,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  min: number
  rows?: number
}) {
  const len = value.trim().length

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label className="text-xs">{label}</Label>
        <span
          className={`text-[10px] ${len >= min ? "text-green-400" : "text-muted-foreground"}`}
        >
          {len}/{min} min
        </span>
      </div>
      <Textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={rows}
        className="min-h-0 resize-none rounded-lg text-sm"
      />
    </div>
  )
}
