"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Check, Layers, Plus, Wallet, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Field, SilverButton } from "@/components/design/surface"
import { WalletIcon } from "@/components/design/wallet-icon"
import { NUM, useC } from "@/lib/design/palette"
import { capitalizeWords } from "@/lib/utils"
import { createPaymentPlatform, updatePaymentPlatform } from "./actions"

type Kind = "service" | "account"

type Platform = {
  id: string
  name: string
  address: string | null
  isActive: boolean
  parentId: string | null
}

type ServiceOption = { id: string; name: string }

// Select value for "create a new service" — never a real platform id.
const NEW_SERVICE = "__new_service__"

// One-click names for the new-service field; each has a brand chip in
// lib/design/wallet-icons.ts. Ones that already exist are hidden.
const COMMON_SERVICES = ["Cash App", "Chime", "PayPal", "Venmo", "Zelle", "Crypto"]

type Props =
  | {
      mode: "create"
      kind: Kind
      platform?: undefined
      services: ServiceOption[]
      trigger?: React.ReactNode
    }
  | {
      mode: "edit"
      kind: Kind
      platform: Platform
      services: ServiceOption[]
      trigger: React.ReactNode
    }

export function PlatformFormDialog(props: Props) {
  const C = useC()
  const router = useRouter()
  const isAccount = props.kind === "account"
  const noun = isAccount ? "Wallet" : "Service"

  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<"form" | "confirm">("form")
  const [isPending, startTransition] = useTransition()

  const initialName = props.mode === "edit" ? props.platform.name : ""
  const initialAddress =
    props.mode === "edit" ? props.platform.address ?? "" : ""
  const initialActive = props.mode === "edit" ? props.platform.isActive : true
  const initialParentId =
    props.mode === "edit" ? props.platform.parentId ?? "" : ""

  const [name, setName] = useState(initialName)
  const [address, setAddress] = useState(initialAddress)
  const [isActive, setIsActive] = useState(initialActive)
  const [parentId, setParentId] = useState<string>(initialParentId)

  // A new wallet can go under a service that doesn't exist yet; with no
  // services at all, that is the only option.
  const allowNewService = isAccount && props.mode === "create"
  const startCreatingService = allowNewService && props.services.length === 0
  const [creatingService, setCreatingService] = useState(startCreatingService)
  const [newServiceName, setNewServiceName] = useState("")

  // Reset state when opening — done at the call site (not in an effect)
  // so we don't trigger cascading renders.
  const openDialog = () => {
    setStep("form")
    setName(initialName)
    setAddress(initialAddress)
    setIsActive(initialActive)
    setParentId(initialParentId)
    setCreatingService(startCreatingService)
    setNewServiceName("")
    setOpen(true)
  }

  const handleServiceChange = (value: string) => {
    if (value === NEW_SERVICE) {
      setCreatingService(true)
      setParentId("")
    } else {
      setCreatingService(false)
      setParentId(value)
    }
  }

  const trimmedName = name.trim()
  const trimmedAddress = address.trim()
  const trimmedServiceName = newServiceName.trim()
  // A typed name that matches an existing service just selects that service.
  const matchedService = creatingService
    ? props.services.find(
        (s) => s.name.toLowerCase() === trimmedServiceName.toLowerCase(),
      )
    : undefined
  const isNewService = creatingService && !matchedService
  const hasService = creatingService
    ? trimmedServiceName.length > 0
    : parentId.length > 0
  const canReview =
    trimmedName.length > 0 &&
    (!isAccount || (hasService && trimmedAddress.length > 0))
  const resolvedParentId = matchedService?.id ?? parentId
  const parentName = isNewService
    ? trimmedServiceName
    : props.services.find((s) => s.id === resolvedParentId)?.name
  const existingServiceNames = new Set(
    props.services.map((s) => s.name.toLowerCase()),
  )
  const serviceSuggestions = COMMON_SERVICES.filter(
    (service) => !existingServiceNames.has(service.toLowerCase()),
  )

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canReview) {
      if (isAccount && !hasService)
        toast.error(
          creatingService
            ? "Enter a name for the new service."
            : "Pick a service for this wallet.",
        )
      else if (isAccount && !trimmedAddress)
        toast.error("Address is required for wallets.")
      return
    }
    setStep("confirm")
  }

  const handleConfirm = () => {
    startTransition(async () => {
      const payload = {
        name: trimmedName,
        address: isAccount ? trimmedAddress : null,
        isActive,
        parentId: isAccount && !isNewService ? resolvedParentId : null,
      }
      const result =
        props.mode === "create"
          ? await createPaymentPlatform({
              ...payload,
              newServiceName:
                isAccount && isNewService ? trimmedServiceName : null,
            })
          : await updatePaymentPlatform(props.platform.id, payload)

      if (result?.error) {
        toast.error(result.error)
        // Bounce back to the form so the user can fix things.
        setStep("form")
        return
      }
      toast.success(
        props.mode === "create"
          ? `${noun} added`
          : `${noun} updated`,
      )
      setOpen(false)
      router.refresh()
    })
  }

  const trigger = props.trigger ?? (
    <SilverButton type="button" className="gap-1.5 px-3 py-1.5">
      <Plus className="h-3.5 w-3.5" />
      Add {noun}
    </SilverButton>
  )

  return (
    <>
      <span onClick={openDialog} className="inline-flex">
        {trigger}
      </span>

      {open && (
        <Modal onDismiss={() => !isPending && setOpen(false)}>
          <ModalHeader
            icon={isAccount ? <Wallet className="h-4 w-4" /> : <Layers className="h-4 w-4" />}
            title={
              step === "confirm"
                ? `Confirm ${noun}`
                : props.mode === "create"
                  ? `Add ${noun}`
                  : `Edit ${noun}`
            }
            subtitle={
              step === "confirm"
                ? "Review the details before saving."
                : isAccount
                  ? "A specific wallet under a service."
                  : "A top-level payment service (e.g. CashApp, Chime)."
            }
            onClose={() => !isPending && setOpen(false)}
          />

          {step === "form" ? (
            <form onSubmit={handleReview} className="space-y-4 p-5">
              {isAccount && (
                <Field
                  label="Service"
                  required
                  hint={
                    creatingService
                      ? "The service this wallet belongs to (e.g. Cash App). It's created with the wallet."
                      : undefined
                  }
                >
                  <div className="space-y-2">
                    {props.services.length > 0 && (
                      <Select
                        value={creatingService ? NEW_SERVICE : parentId}
                        onValueChange={handleServiceChange}
                        disabled={isPending}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select service" />
                        </SelectTrigger>
                        <SelectContent>
                          {props.services.map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                              <span className="flex items-center gap-2">
                                <WalletIcon name={s.name} size="sm" />
                                <span>{s.name}</span>
                              </span>
                            </SelectItem>
                          ))}
                          {allowNewService && (
                            <SelectItem value={NEW_SERVICE}>
                              <span className="flex items-center gap-2">
                                <Plus className="h-3.5 w-3.5" />
                                <span>New service…</span>
                              </span>
                            </SelectItem>
                          )}
                        </SelectContent>
                      </Select>
                    )}

                    {creatingService && (
                      <>
                        <Input
                          value={newServiceName}
                          onChange={(e) =>
                            setNewServiceName(capitalizeWords(e.target.value))
                          }
                          placeholder="New service name, e.g. Cash App"
                          aria-label="New service name"
                          disabled={isPending}
                        />
                        {serviceSuggestions.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {serviceSuggestions.map((service) => {
                              const selected =
                                trimmedServiceName.toLowerCase() ===
                                service.toLowerCase()
                              return (
                                <button
                                  key={service}
                                  type="button"
                                  onClick={() => setNewServiceName(service)}
                                  disabled={isPending}
                                  aria-pressed={selected}
                                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0 disabled:hover:translate-y-0"
                                  style={
                                    selected
                                      ? {
                                          background: C.elevated,
                                          borderColor: "transparent",
                                          color: C.elevatedInk,
                                          boxShadow: C.activeShadow,
                                        }
                                      : {
                                          background: C.sunken,
                                          borderColor: C.border,
                                          color: C.inkMuted,
                                        }
                                  }
                                >
                                  <span aria-hidden="true" className="inline-flex">
                                    <WalletIcon name={service} size="xs" />
                                  </span>
                                  {service}
                                </button>
                              )
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </Field>
              )}

              <Field
                label="Name"
                required
                hint={
                  isAccount
                    ? "A label for this wallet — e.g. \"Main Cash App\""
                    : "e.g. CashApp, Chime, Stripe, Crypto"
                }
              >
                <Input
                  value={name}
                  onChange={(e) => setName(capitalizeWords(e.target.value))}
                  placeholder={isAccount ? "e.g. Main Cash App" : "e.g. CashApp"}
                  autoFocus
                  required
                  disabled={isPending}
                />
              </Field>

              {isAccount && (
                <Field
                  label="Address"
                  required
                  hint="$cashtag, @venmo, email, phone, crypto wallet, paypal.me link — whatever identifies this wallet."
                >
                  <Input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="e.g. $cashtag, name@example.com, TXY…"
                    required
                    disabled={isPending}
                  />
                </Field>
              )}

              {props.mode === "edit" && (
                <div
                  className="flex items-center justify-between rounded-lg border p-3"
                  style={{ background: C.sunken, borderColor: C.border }}
                >
                  <div>
                    <p className="text-xs font-medium" style={{ color: C.ink }}>
                      Active
                    </p>
                    <p className="text-[11px]" style={{ color: C.inkSubtle }}>
                      Inactive {noun.toLowerCase()}s are hidden from new transactions.
                    </p>
                  </div>
                  <Switch
                    checked={isActive}
                    onCheckedChange={setIsActive}
                    disabled={isPending}
                  />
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
                  disabled={!canReview || isPending}
                  className="gap-1.5 px-4 py-2 text-sm"
                >
                  Review
                </SilverButton>
              </ModalFooter>
            </form>
          ) : (
            <div className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {isAccount && (
                  <DetailRow
                    label="Service"
                    sub={isNewService ? "New service" : undefined}
                    value={
                      parentName ? (
                        <span className="inline-flex items-center gap-2">
                          <WalletIcon name={parentName} size="sm" />
                          <span>{parentName}</span>
                        </span>
                      ) : (
                        "—"
                      )
                    }
                  />
                )}
                <DetailRow label={`${noun} Name`} value={trimmedName} />
                {isAccount && (
                  <DetailRow label="Address" value={trimmedAddress} />
                )}
                {props.mode === "edit" && (
                  <DetailRow
                    label="Status"
                    value={
                      <span
                        className="inline-flex items-center gap-1.5 text-sm font-semibold"
                        style={{ color: isActive ? C.pos : C.inkMuted }}
                      >
                        <span
                          className="inline-block h-1.5 w-1.5 rounded-full"
                          style={{
                            background: isActive ? C.pos : C.inkSubtle,
                          }}
                        />
                        {isActive ? "Active" : "Inactive"}
                      </span>
                    }
                  />
                )}
              </div>

              <ModalFooter>
                <SilverButton
                  type="button"
                  onClick={() => setStep("form")}
                  disabled={isPending}
                  className="px-4 py-2 text-sm"
                >
                  Edit details
                </SilverButton>
                <SilverButton
                  type="button"
                  onClick={handleConfirm}
                  disabled={isPending}
                  className="gap-1.5 px-4 py-2 text-sm"
                >
                  {isPending ? (
                    "Saving…"
                  ) : (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Confirm &amp; {props.mode === "create" ? "Create" : "Save"}
                    </>
                  )}
                </SilverButton>
              </ModalFooter>
            </div>
          )}
        </Modal>
      )}
    </>
  )
}

// ─── Modal primitives (shared with detail dialog) ─────────────────────────────

export function Modal({
  children,
  onDismiss,
}: {
  children: React.ReactNode
  onDismiss: () => void
}) {
  const C = useC()
  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center p-2 sm:items-center sm:p-4"
      style={{ background: "rgba(0,0,0,0.45)" }}
      onClick={onDismiss}
    >
      <div
        className="relative flex max-h-[calc(100dvh-1rem)] w-full flex-col overflow-y-auto rounded-xl border sm:max-h-[85vh] sm:max-w-md"
        style={{
          background: C.surface,
          borderColor: C.border,
          boxShadow: "0 24px 48px rgba(0,0,0,0.25)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}

export function ModalHeader({
  icon,
  title,
  subtitle,
  onClose,
}: {
  icon: React.ReactNode
  title: string
  subtitle?: string
  onClose: () => void
}) {
  const C = useC()
  return (
    <div
      className="flex items-start gap-3 border-b px-4 py-4 sm:px-5"
      style={{ borderColor: C.border }}
    >
      <span
        className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border"
        style={{
          background: C.sunken,
          borderColor: C.border,
          color: C.inkMuted,
        }}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <h2
          className="text-base font-semibold tracking-tight"
          style={{ color: C.ink }}
        >
          {title}
        </h2>
        {subtitle && (
          <p className="mt-0.5 text-xs" style={{ color: C.inkMuted }}>
            {subtitle}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors"
        style={{ color: C.inkMuted }}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}

export function ModalFooter({ children }: { children: React.ReactNode }) {
  const C = useC()
  // Full-width equal-column footer: 2 → 50/50, 3 → 33/33/33, N → 100/N.
  // `[&>*]:flex-1` divides the row; `[&_button]:w-full` makes the inner <button>
  // fill its cell even when wrapped (e.g. PlatformFormDialog's trigger <span>).
  return (
    <div
      className="flex flex-col gap-2 border-t px-4 py-3 sm:flex-row sm:px-5 [&>*]:flex-1 [&_button]:w-full"
      style={{ borderColor: C.border, background: C.sunken }}
    >
      {children}
    </div>
  )
}

export function DetailRow({
  label,
  value,
  sub,
}: {
  label: string
  value: React.ReactNode
  sub?: string
}) {
  const C = useC()
  return (
    <div
      className="rounded-lg border p-3"
      style={{ background: C.sunken, borderColor: C.border }}
    >
      <p
        className="text-[10px] font-medium uppercase tracking-wide"
        style={{ color: C.inkSubtle }}
      >
        {label}
      </p>
      <div
        className={`mt-1 break-words text-sm ${NUM}`}
        style={{ color: C.ink }}
      >
        {value}
      </div>
      {sub && (
        <p className="mt-0.5 text-xs" style={{ color: C.inkMuted }}>
          {sub}
        </p>
      )}
    </div>
  )
}
