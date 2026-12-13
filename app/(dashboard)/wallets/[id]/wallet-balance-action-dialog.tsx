"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ArrowUpRight, Banknote, SlidersHorizontal } from "lucide-react"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Field, SilverButton } from "@/components/design/surface"
import { WalletIcon } from "@/components/design/wallet-icon"
import { NUM, useC } from "@/lib/design/palette"
import { formatAmount } from "@/lib/format-amount"
import {
  Modal,
  ModalFooter,
  ModalHeader,
} from "../platform-form-dialog"
import {
  adjustWalletBalance,
  cashoutPaymentPlatform,
  createPlatformTransfer,
} from "../actions"

type ActionKind = "transfer" | "cashout" | "adjust"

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

type WalletSummary = {
  id: string
  name: string
  address: string | null
  parentId: string | null
  parentName: string | null
}

const ACTION_META: Record<
  ActionKind,
  {
    title: string
    submitLabel: string
    counterpartyLabel?: string
    counterpartyPlaceholder?: string
    icon: React.ReactNode
  }
> = {
  transfer: {
    title: "Transfer",
    submitLabel: "Transfer",
    counterpartyLabel: "To wallet",
    counterpartyPlaceholder: "Select destination wallet",
    icon: <ArrowUpRight className="h-4 w-4" />,
  },
  cashout: {
    title: "Cashout",
    submitLabel: "Record Cashout",
    icon: <Banknote className="h-4 w-4" />,
  },
  adjust: {
    title: "Adjust Balance",
    submitLabel: "Save Adjustment",
    icon: <SlidersHorizontal className="h-4 w-4" />,
  },
}

export function WalletBalanceActionDialog({
  kind,
  wallet,
  walletOptions,
  serviceOptions,
  trigger,
}: {
  kind: ActionKind
  wallet: WalletSummary
  walletOptions: WalletOption[]
  serviceOptions: ServiceOption[]
  trigger: React.ReactNode
}) {
  const C = useC()
  const router = useRouter()
  const meta = ACTION_META[kind]
  const needsCounterparty = kind === "transfer"
  const hasNote = kind === "cashout" || kind === "adjust"
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState("")
  const [note, setNote] = useState("")
  const [direction, setDirection] = useState<"add" | "remove">("add")
  const [serviceId, setServiceId] = useState(wallet.parentId ?? "")
  const [counterpartyId, setCounterpartyId] = useState("")
  const [isPending, startTransition] = useTransition()

  const filteredWalletOptions = walletOptions.filter(
    (option) => option.serviceId === serviceId,
  )
  const selectedService = serviceOptions.find(
    (option) => option.id === serviceId,
  )
  const selectedCounterparty = filteredWalletOptions.find(
    (option) => option.id === counterpartyId,
  )
  const numericAmount = Number(amount)
  const canSubmit =
    Number.isFinite(numericAmount) &&
    numericAmount > 0 &&
    (!needsCounterparty || (serviceId.length > 0 && counterpartyId.length > 0))

  const openDialog = () => {
    setAmount("")
    setNote("")
    setDirection("add")
    setServiceId(wallet.parentId ?? "")
    setCounterpartyId("")
    setOpen(true)
  }

  const handleServiceChange = (nextServiceId: string) => {
    setServiceId(nextServiceId)
    setCounterpartyId("")
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canSubmit) return

    startTransition(async () => {
      const result =
        kind === "cashout"
          ? await cashoutPaymentPlatform({
              platformId: wallet.id,
              amount: numericAmount,
              note: note.trim() || null,
            })
          : kind === "adjust"
            ? await adjustWalletBalance({
                platformId: wallet.id,
                amount: numericAmount,
                direction,
                note: note.trim() || null,
              })
            : await createPlatformTransfer({
                fromPlatformId: wallet.id,
                toPlatformId: counterpartyId,
                amount: numericAmount,
              })

      if ("error" in result) {
        toast.error(result.error)
        return
      }

      toast.success(`${meta.title} recorded`)
      setOpen(false)
      router.refresh()
    })
  }

  return (
    <>
      <span onClick={openDialog} className="inline-flex">
        {trigger}
      </span>

      {open && (
        <Modal onDismiss={() => !isPending && setOpen(false)}>
          <ModalHeader
            icon={meta.icon}
            title={meta.title}
            subtitle={
              kind === "cashout"
                ? "Withdraw money from this wallet and keep the audit trail."
                : kind === "adjust"
                  ? "Manually add or remove money to correct this wallet's balance."
                  : "Move money between payment wallets."
            }
            onClose={() => !isPending && setOpen(false)}
          />

          <form onSubmit={handleSubmit} className="space-y-4 p-5">
            <div
              className="flex items-center gap-3 rounded-lg border p-3"
              style={{ background: C.sunken, borderColor: C.border }}
            >
              <WalletIcon
                name={wallet.name}
                parentName={wallet.parentName}
                size="md"
              />
              <div className="min-w-0">
                <p
                  className="truncate text-sm font-semibold"
                  style={{ color: C.ink }}
                >
                  {wallet.name}
                </p>
                <p
                  className={`truncate text-xs ${NUM}`}
                  style={{ color: C.inkMuted }}
                >
                  {wallet.address ?? "No address"}
                </p>
              </div>
            </div>

            {needsCounterparty && (
              <Field label="Service" required>
                <Select
                  value={serviceId}
                  onValueChange={handleServiceChange}
                  disabled={isPending || serviceOptions.length === 0}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={
                        serviceOptions.length === 0
                          ? "No services available"
                          : "Select service"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {serviceOptions.map((option) => (
                      <SelectItem key={option.id} value={option.id}>
                        <span className="flex items-center gap-2">
                          <WalletIcon name={option.name} size="sm" />
                          <span>{option.name}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}

            {needsCounterparty && (
              <Field label={meta.counterpartyLabel} required>
                <Select
                  value={counterpartyId}
                  onValueChange={setCounterpartyId}
                  disabled={
                    isPending ||
                    serviceId.length === 0 ||
                    filteredWalletOptions.length === 0
                  }
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={
                        serviceId.length === 0
                          ? "Select a service first"
                          : filteredWalletOptions.length === 0
                            ? "No wallets available for this service"
                            : meta.counterpartyPlaceholder
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredWalletOptions.map((option) => (
                      <SelectItem key={option.id} value={option.id}>
                        <span className="flex items-center gap-2">
                          <WalletIcon
                            name={option.name}
                            parentName={option.serviceName}
                            size="sm"
                          />
                          <span>{option.name}</span>
                          {!option.isActive && (
                            <span
                              className="text-[10px]"
                              style={{ color: C.inkSubtle }}
                            >
                              Inactive
                            </span>
                          )}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}

            {selectedCounterparty && (
              <div
                className="rounded-lg border p-3 text-xs"
                style={{
                  background: C.sunken,
                  borderColor: C.border,
                  color: C.inkMuted,
                }}
              >
                {selectedService?.name ??
                  selectedCounterparty.serviceName ??
                  "Wallet"}{" "}
                -{" "}
                {selectedCounterparty.address ?? "No address"}
              </div>
            )}

            {kind === "adjust" && (
              <Field label="Direction" required>
                <div className="grid grid-cols-2 gap-2">
                  {(["add", "remove"] as const).map((dir) => {
                    const active = direction === dir
                    return (
                      <button
                        key={dir}
                        type="button"
                        onClick={() => setDirection(dir)}
                        disabled={isPending}
                        className="rounded-lg border px-3 py-2 text-sm font-medium transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0"
                        style={{
                          background: active ? C.elevated : C.sunken,
                          borderColor: active
                            ? dir === "add"
                              ? C.pos
                              : C.neg
                            : C.border,
                          color: active ? C.elevatedInk : C.inkMuted,
                        }}
                      >
                        {dir === "add" ? "Add money" : "Remove money"}
                      </button>
                    )
                  })}
                </div>
              </Field>
            )}

            <Field label="Amount" required>
              <Input
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                placeholder="0.00"
                disabled={isPending}
                autoFocus
              />
            </Field>

            {hasNote && (
              <Field
                label="Note"
                hint={
                  kind === "cashout"
                    ? "Optional audit note for this withdrawal."
                    : "Optional note explaining this adjustment."
                }
              >
                <Input
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  maxLength={500}
                  placeholder={
                    kind === "cashout"
                      ? "e.g. Bank withdrawal"
                      : "e.g. Reconciliation correction"
                  }
                  disabled={isPending}
                />
              </Field>
            )}

            {canSubmit && (
              <div
                className="rounded-lg border p-3 text-xs"
                style={{
                  background: C.sunken,
                  borderColor: C.border,
                  color: C.inkMuted,
                }}
              >
                {meta.title}:{" "}
                <span
                  style={{
                    color:
                      kind === "adjust"
                        ? direction === "add"
                          ? C.pos
                          : C.neg
                        : C.ink,
                  }}
                >
                  {kind === "adjust" && direction === "remove" ? "-" : ""}
                  {formatAmount(numericAmount)}
                </span>
              </div>
            )}

            <ModalFooter>
              <SilverButton
                type="button"
                onClick={() => setOpen(false)}
                disabled={isPending}
                className="px-4 py-2 text-sm"
              >
                Cancel
              </SilverButton>
              <SilverButton
                type="submit"
                disabled={!canSubmit || isPending}
                className="px-4 py-2 text-sm"
              >
                {isPending ? "Saving..." : meta.submitLabel}
              </SilverButton>
            </ModalFooter>
          </form>
        </Modal>
      )}
    </>
  )
}
