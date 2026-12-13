"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  CheckCircle2,
  Lock,
  Loader2,
  ShieldX,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { WalletSelector } from "@/components/transactions/wallet-selector"
import { WalletIcon } from "@/components/design/wallet-icon"
import { TransactionDetailShell, TransactionModalFrame } from "@/components/transactions/transaction-detail-shell"
import { useC } from "@/lib/design/palette"
import { formatAmount } from "@/lib/format-amount"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  breakLock,
  type LockType,
} from "@/lib/redeem-locks"
import {
  approveRedeem,
  declineRedeem,
  getRedeemDetail,
  payRedeem,
  reverseRedeem,
} from "./actions"
import type { PermissionKey } from "@/lib/permission-types"

type Platform = {
  id: string
  name: string
  address: string | null
  parentId: string | null
  parentName: string | null
}
type CurrentUser = { id: string; username: string; role: string }
type Status = "PENDING" | "APPROVED" | "PAID" | "DECLINED"

type Detail = NonNullable<Awaited<ReturnType<typeof getRedeemDetail>>>

type Props = {
  transactionId: string | null
  onClose: () => void
  platforms: Platform[]
  user: CurrentUser
  permissions: Record<PermissionKey, boolean>
  initialPanel?: Panel
}

type LockState =
  | { kind: "idle" }
  | { kind: "acquiring" }
  | { kind: "acquired" }
  | { kind: "denied"; holder?: string }
  | { kind: "not-needed" } // for terminal statuses

export type Panel =
  | "main"
  | "approve"
  | "pay"
  | "decline"
  | "reverse"

function lockTypeFor(status: Status | undefined): LockType | null {
  if (status === "PENDING") return "pending"
  if (status === "APPROVED") return "approved"
  return null
}

export function RedeemDetailModal({
  transactionId,
  onClose,
  platforms,
  user,
  permissions,
  initialPanel = "main",
}: Props) {
  if (!transactionId) return null

  return (
    <RedeemDetailModalContent
      key={`${transactionId}:${initialPanel}`}
      transactionId={transactionId}
      onClose={onClose}
      platforms={platforms}
      user={user}
      permissions={permissions}
      initialPanel={initialPanel}
    />
  )
}

function RedeemDetailModalContent({
  transactionId,
  onClose,
  platforms,
  user,
  permissions,
  initialPanel,
}: Omit<Props, "transactionId"> & { transactionId: string; initialPanel: Panel }) {
  const router = useRouter()
  const [detail, setDetail] = useState<Detail | null>(null)
  const [loading, setLoading] = useState(true)
  const [lockState, setLockState] = useState<LockState>({ kind: "idle" })
  const [panel, setPanel] = useState<Panel>(initialPanel)
  const [note, setNote] = useState("")
  const [reason, setReason] = useState("")
  const [paymentServiceId, setPaymentServiceId] = useState("")
  const [paymentPlatformId, setPaymentPlatformId] = useState("")
  const [adjustedAmount, setAdjustedAmount] = useState("")
  const [approveReviewOpen, setApproveReviewOpen] = useState(false)
  const [reverseTarget, setReverseTarget] = useState<"PENDING" | "APPROVED">("PENDING")
  const [isPending, startTransition] = useTransition()
  const C = useC()

  const status = detail?.status as Status | undefined
  const targetLock = lockTypeFor(status)

  // Fetch detail when the modal opens. Locks are managed manually from the
  // queue cards, so opening a modal never claims work by itself.
  useEffect(() => {
    let cancelled = false

    ;(async () => {
      const d = await getRedeemDetail(transactionId)
      if (cancelled) return
      setDetail(d ?? null)
      setLoading(false)
      if (!d) return
      setAdjustedAmount(
        Number(d.finalAmount) !== Number(d.amount)
          ? String(Number(d.finalAmount))
          : "",
      )
      const lt = lockTypeFor(d.status as Status)
      if (!lt) {
        setLockState({ kind: "not-needed" })
        return
      }
      const lock =
        lt === "pending" ? d.pendingLock : d.approvedLock
      if (!lock) {
        setLockState({ kind: "idle" })
      } else if (lock.userId === user.id) {
        setLockState({ kind: "acquired" })
      } else {
        setLockState({
          kind: "denied",
          holder: lock.user.username,
        })
      }
    })()

    return () => {
      cancelled = true
    }
  }, [transactionId, user.id])

  const showPanel = (nextPanel: Panel) => {
    setApproveReviewOpen(false)
    setPanel(nextPanel)
  }

  const handleAdjustedAmountChange = (value: string) => {
    setAdjustedAmount(value)
    setApproveReviewOpen(false)
  }

  const handleClose = () => {
    onClose()
  }

  const handleBreakLock = () => {
    if (!transactionId || !targetLock) return
    if (!confirm("Force-release the lock held by another user? They will lose unsaved work.")) return
    startTransition(async () => {
      const r = await breakLock(transactionId, targetLock)
      if ("error" in r) {
        toast.error(r.error)
        return
      }
      toast.success("Lock broken")
      setLockState({ kind: "idle" })
      router.refresh()
    })
  }

  const handleApprove = () => {
    if (!transactionId || !detail) return
    const finalAmount =
      adjustedAmount.trim() === ""
        ? Number(detail.amount)
        : Number(adjustedAmount)
    startTransition(async () => {
      const r = await approveRedeem(transactionId, {
        note,
        finalAmount,
      })
      if ("error" in r) {
        toast.error(r.error)
        return
      }
      toast.success("Redeem approved")
      router.refresh()
      onClose()
    })
  }

  const handleDecline = () => {
    if (!transactionId) return
    startTransition(async () => {
      const r = await declineRedeem(transactionId, reason)
      if ("error" in r) {
        toast.error(r.error)
        return
      }
      toast.success("Redeem declined")
      router.refresh()
      onClose()
    })
  }

  const handlePay = () => {
    if (!transactionId) return
    startTransition(async () => {
      const r = await payRedeem(transactionId, { paymentPlatformId })
      if ("error" in r) {
        toast.error(r.error)
        return
      }
      toast.success("Redeem marked paid")
      router.refresh()
      onClose()
    })
  }

  const handleReverse = () => {
    if (!transactionId) return
    startTransition(async () => {
      const r = await reverseRedeem(transactionId, {
        targetStatus: reverseTarget,
        reason,
      })
      if ("error" in r) {
        toast.error(r.error)
        return
      }
      toast.success(`Redeem reversed to ${reverseTarget.toLowerCase()}`)
      router.refresh()
      onClose()
    })
  }

  if (loading || !detail) {
    return (
      <TransactionModalFrame onClose={handleClose} closeDisabled={isPending}>
        <div className="flex min-h-72 items-center justify-center">
          {loading ? (
            <Loader2 className="h-5 w-5 animate-spin" style={{ color: C.inkMuted }} />
          ) : (
            <p className="text-sm" style={{ color: C.inkMuted }}>
              Redeem not found.
            </p>
          )}
        </div>
      </TransactionModalFrame>
    )
  }

  const parsedAdjustedAmount =
    adjustedAmount.trim() === "" ? null : Number(adjustedAmount)
  const approvalFinalAmount =
    parsedAdjustedAmount === null ? Number(detail.amount) : parsedAdjustedAmount
  const amountChanged =
    parsedAdjustedAmount !== null &&
    Number.isFinite(parsedAdjustedAmount) &&
    parsedAdjustedAmount !== Number(detail.amount)
  const actionPanel =
    panel === "approve" ? (
      <ApproveActionRail
        note={note}
        onNoteChange={setNote}
        originalAmount={Number(detail.amount)}
        adjustedAmount={adjustedAmount}
        onAdjustedAmountChange={handleAdjustedAmountChange}
        canAdjustAmount={permissions["redeem.adjust_amount"]}
        amountChanged={amountChanged}
        finalAmount={approvalFinalAmount}
        reviewOpen={approveReviewOpen}
        onReviewOpenChange={setApproveReviewOpen}
        onConfirm={handleApprove}
        disabled={isPending}
      />
    ) : panel === "decline" ? (
      <DeclineActionRail
        reason={reason}
        onReasonChange={setReason}
        onConfirm={handleDecline}
        disabled={isPending}
      />
    ) : panel === "pay" ? (
      <PayActionRail
        platforms={platforms}
        paymentServiceId={paymentServiceId}
        onPaymentServiceIdChange={(value) => {
          setPaymentServiceId(value)
          setPaymentPlatformId("")
        }}
        paymentPlatformId={paymentPlatformId}
        onPaymentPlatformIdChange={setPaymentPlatformId}
        onConfirm={handlePay}
        disabled={isPending}
      />
    ) : panel === "reverse" ? (
      <ReverseActionRail
        status={detail.status as Status}
        reverseTarget={reverseTarget}
        onReverseTargetChange={setReverseTarget}
        reason={reason}
        onReasonChange={setReason}
        onConfirm={handleReverse}
        disabled={isPending}
      />
    ) : undefined
  const headerActions =
    lockState.kind === "acquired" && detail.status === "PENDING" ? (
      <>
        {permissions["redeem.decline"] && (
          <HeaderActionButton
            label="Decline"
            onClick={() => showPanel("decline")}
            disabled={isPending}
          />
        )}
        {permissions["redeem.approve"] && (
          <HeaderActionButton
            label="Approve"
            onClick={() => showPanel("approve")}
            disabled={isPending}
          />
        )}
      </>
    ) : lockState.kind === "acquired" && detail.status === "APPROVED" ? (
      <>
        {permissions["redeem.reverse"] && (
          <HeaderActionButton
            label="Reverse"
            onClick={() => {
              setReverseTarget("PENDING")
              showPanel("reverse")
            }}
            disabled={isPending}
          />
        )}
        {permissions["redeem.decline"] && (
          <HeaderActionButton
            label="Decline"
            onClick={() => showPanel("decline")}
            disabled={isPending}
          />
        )}
        {permissions["redeem.pay"] && (
          <HeaderActionButton
            label="Pay"
            onClick={() => showPanel("pay")}
            disabled={isPending}
          />
        )}
      </>
    ) : detail.status === "PAID" && permissions["redeem.reverse"] ? (
      <HeaderActionButton
        label="Reverse"
        onClick={() => showPanel("reverse")}
        disabled={isPending}
      />
    ) : undefined

  return (
    <TransactionDetailShell
      detail={detail}
      onClose={handleClose}
      closeDisabled={isPending}
      actionPanel={actionPanel}
      headerActions={headerActions}
    >
      {panel === "main" && (
        <>
          <LockBanner
            lockState={lockState}
            user={user}
            onBreak={handleBreakLock}
            isPending={isPending}
          />
        </>
      )}

    </TransactionDetailShell>
  )
}

function ApproveActionRail({
  note,
  onNoteChange,
  originalAmount,
  adjustedAmount,
  onAdjustedAmountChange,
  canAdjustAmount,
  amountChanged,
  finalAmount,
  reviewOpen,
  onReviewOpenChange,
  onConfirm,
  disabled,
}: {
  note: string
  onNoteChange: (value: string) => void
  originalAmount: number
  adjustedAmount: string
  onAdjustedAmountChange: (value: string) => void
  canAdjustAmount: boolean
  amountChanged: boolean
  finalAmount: number
  reviewOpen: boolean
  onReviewOpenChange: (open: boolean) => void
  onConfirm: () => void
  disabled: boolean
}) {
  const canReview =
    note.trim().length >= 10 &&
    Number.isFinite(finalAmount) &&
    finalAmount > 0

  if (reviewOpen) {
    return (
      <DecisionReviewCard
        title={
          amountChanged
            ? "Approve Redeem With Adjusted Amount"
            : "Approve Redeem"
        }
        body={
          amountChanged
            ? `Final amount will be ${formatAmount(finalAmount)}. Confirm to approve this redeem with the adjusted amount.`
            : `Final amount will remain ${formatAmount(finalAmount)}. Confirm to approve this redeem.`
        }
        confirmLabel={disabled ? "Approving..." : "Confirm Approval"}
        onBack={() => onReviewOpenChange(false)}
        onConfirm={onConfirm}
        disabled={disabled}
      />
    )
  }

  return (
    <CompactActionRail title="Approve Redeem">
      <RailCard>
        <AmountTile label="Original amount" value={formatAmount(originalAmount)} />
      </RailCard>

      <RailCard>
        <EditableAmountTile
          value={adjustedAmount}
          onChange={onAdjustedAmountChange}
          disabled={!canAdjustAmount || disabled}
        />
      </RailCard>

      <RailCard>
        <NoteField
          label="Approval note"
          value={note}
          onChange={onNoteChange}
          min={10}
          rows={2}
        />
      </RailCard>

      <Button
        onClick={() => onReviewOpenChange(true)}
        disabled={!canReview || disabled}
        className="w-full"
      >
        Review Approval
      </Button>
    </CompactActionRail>
  )
}

function HeaderActionButton({
  label,
  onClick,
  disabled,
}: {
  label: string
  onClick: () => void
  disabled: boolean
}) {
  const C = useC()

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-8 items-center justify-center rounded-lg border px-3 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50"
      style={{
        background: C.sunken,
        borderColor: C.border,
        color: C.ink,
      }}
    >
      {label}
    </button>
  )
}

function DeclineActionRail({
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
    <CompactActionRail title="Decline Redeem">
      <RailCard>
        <NoteField
          label="Decline note"
          value={reason}
          onChange={onReasonChange}
          min={10}
          rows={2}
        />
      </RailCard>
      <Button
        variant="destructive"
        onClick={onConfirm}
        disabled={disabled || reason.trim().length < 10}
        className="w-full"
      >
        {disabled ? "Declining..." : "Confirm Decline"}
      </Button>
    </CompactActionRail>
  )
}

function PayActionRail({
  platforms,
  paymentServiceId,
  onPaymentServiceIdChange,
  paymentPlatformId,
  onPaymentPlatformIdChange,
  onConfirm,
  disabled,
}: {
  platforms: Platform[]
  paymentServiceId: string
  onPaymentServiceIdChange: (value: string) => void
  paymentPlatformId: string
  onPaymentPlatformIdChange: (value: string) => void
  onConfirm: () => void
  disabled: boolean
}) {
  const C = useC()
  const services = useMemo(() => {
    const seen = new Map<string, string>()
    for (const platform of platforms) {
      if (platform.parentId && !seen.has(platform.parentId)) {
        seen.set(platform.parentId, platform.parentName ?? platform.parentId)
      }
    }
    return Array.from(seen, ([id, name]) => ({
      id,
      name,
      address: null,
      serviceName: null,
    }))
  }, [platforms])

  const wallets = useMemo(
    () =>
      platforms
        .filter((platform) => platform.parentId === paymentServiceId)
        .map((platform) => ({
          id: platform.id,
          name: platform.name,
          address: platform.address,
          serviceName: platform.parentName,
        })),
    [platforms, paymentServiceId],
  )

  return (
    <CompactActionRail title="Pay Redeem">
      <RailCard>
        <div className="space-y-2">
          <Label className="text-xs" htmlFor="service">
            Service
          </Label>
          <Select
            value={paymentServiceId}
            onValueChange={onPaymentServiceIdChange}
            disabled={disabled}
          >
            <SelectTrigger id="service">
              <SelectValue placeholder="Choose a service" />
            </SelectTrigger>
            <SelectContent>
              {services.length === 0 ? (
                <div className="p-2 text-sm" style={{ color: C.inkSubtle }}>
                  No active services.
                </div>
              ) : (
                services.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    <span className="flex items-center gap-2">
                      <WalletIcon name={s.name} parentName={null} size="sm" />
                      <span>{s.name}</span>
                    </span>
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
        </div>
      </RailCard>
      <RailCard>
        <div className="space-y-2">
          <Label className="text-xs" htmlFor="wallet">
            Wallet
          </Label>
          <WalletSelector
            wallets={wallets}
            value={paymentPlatformId}
            onChange={onPaymentPlatformIdChange}
            disabled={disabled || !paymentServiceId}
            placeholder={
              paymentServiceId
                ? "Choose how you paid"
                : "Select a service first"
            }
          />
        </div>
      </RailCard>
      <Button
        onClick={onConfirm}
        disabled={disabled || !paymentPlatformId}
        className="w-full"
      >
        {disabled ? "Saving..." : "Confirm Paid"}
      </Button>
    </CompactActionRail>
  )
}

function ReverseActionRail({
  status,
  reverseTarget,
  onReverseTargetChange,
  reason,
  onReasonChange,
  onConfirm,
  disabled,
}: {
  status: Status
  reverseTarget: "PENDING" | "APPROVED"
  onReverseTargetChange: (value: "PENDING" | "APPROVED") => void
  reason: string
  onReasonChange: (value: string) => void
  onConfirm: () => void
  disabled: boolean
}) {
  return (
    <CompactActionRail title="Reverse Redeem">
      {status === "PAID" && (
        <RailCard>
          <div className="space-y-2">
            <Label className="text-xs" htmlFor="reverse-target">
              Move back to
            </Label>
            <Select
              value={reverseTarget}
              onValueChange={(value) =>
                onReverseTargetChange(value as "PENDING" | "APPROVED")
              }
              disabled={disabled}
            >
              <SelectTrigger id="reverse-target">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PENDING">Pending</SelectItem>
                <SelectItem value="APPROVED">Approved</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </RailCard>
      )}
      <RailCard>
        <NoteField
          label="Reversal reason"
          value={reason}
          onChange={onReasonChange}
          min={10}
          rows={2}
        />
      </RailCard>
      <Button
        variant="destructive"
        onClick={onConfirm}
        disabled={disabled || reason.trim().length < 10}
        className="w-full"
      >
        {disabled ? "Reversing..." : "Confirm Reverse"}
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

function AmountTile({
  label,
  value,
}: {
  label: string
  value: string
}) {
  const C = useC()

  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-medium" style={{ color: C.inkMuted }}>
        {label}
      </p>
      <div
        className="flex h-10 items-center rounded-md border px-3 text-sm font-medium"
        style={{
          background: C.surface,
          borderColor: C.border,
          color: C.ink,
        }}
      >
        {value}
      </div>
    </div>
  )
}

function EditableAmountTile({
  value,
  onChange,
  disabled,
}: {
  value: string
  onChange: (value: string) => void
  disabled: boolean
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-medium text-muted-foreground">Adjusted amount</p>
      <input
        id="approve-adjusted-amount"
        inputMode="decimal"
        value={value}
        placeholder="-"
        onChange={(event) => onChange(event.target.value.replace(/[^\d.]/g, ""))}
        disabled={disabled}
        className="h-10 w-full rounded-md border bg-background px-3 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60"
      />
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

function DecisionReviewCard({
  title,
  body,
  confirmLabel,
  onBack,
  onConfirm,
  disabled,
}: {
  title: string
  body: string
  confirmLabel: string
  onBack: () => void
  onConfirm: () => void
  disabled: boolean
}) {
  const C = useC()

  return (
    <div
      className="space-y-4 rounded-xl border p-4"
      style={{
        background: C.sunken,
        borderColor: C.borderStrong,
      }}
    >
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: C.pos }} />
        <div>
          <p className="text-sm font-semibold" style={{ color: C.ink }}>
            {title}
          </p>
          <p className="mt-1 text-xs leading-5" style={{ color: C.inkMuted }}>
            {body}
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          disabled={disabled}
          className="flex-1"
        >
          Back
        </Button>
        <Button type="button" onClick={onConfirm} disabled={disabled} className="flex-1">
          {confirmLabel}
        </Button>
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
  onChange: (v: string) => void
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
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        className="min-h-0 resize-none rounded-lg text-sm"
      />
    </div>
  )
}


function LockBanner({
  lockState,
  user,
  onBreak,
  isPending,
}: {
  lockState: LockState
  user: CurrentUser
  onBreak: () => void
  isPending: boolean
}) {
  const C = useC()

  if (lockState.kind === "acquired") return null
  if (lockState.kind === "acquiring") {
    return (
      <div
        className="flex items-center gap-2 rounded-lg border p-3 text-xs"
        style={{
          background: C.sunken,
          borderColor: C.border,
          color: C.inkMuted,
        }}
      >
        <Loader2 className="h-3 w-3 animate-spin" />
        Acquiring lock…
      </div>
    )
  }
  if (lockState.kind === "denied") {
    const canBreak =
      user.role === "ADMIN" || user.role === "MANAGER" || user.role === "SUPER_ADMIN"
    return (
      <div
        className="space-y-2 rounded-lg border p-3 text-xs"
        style={{
          background: C.sunken,
          borderColor: C.borderStrong,
          color: C.ink,
        }}
      >
        <div className="flex items-center gap-2">
          <Lock className="h-3 w-3" style={{ color: C.inkMuted }} />
          Locked by <span className="">{lockState.holder ?? "another user"}</span>. Actions disabled.
        </div>
        {canBreak && (
          <Button
            variant="outline"
            size="sm"
            onClick={onBreak}
            disabled={isPending}
            className="h-7"
          >
            <ShieldX className="h-3 w-3 mr-1" />
            Break lock
          </Button>
        )}
      </div>
    )
  }
  if (lockState.kind === "not-needed") {
    return null
  }
  return null
}
