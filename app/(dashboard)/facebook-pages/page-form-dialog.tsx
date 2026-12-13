"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Check, Globe, Plus, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Field, SilverButton } from "@/components/design/surface"
import { NUM, useC } from "@/lib/design/palette"
import { capitalizeWords } from "@/lib/utils"
import { createFacebookPage, updateFacebookPage } from "./actions"

type Page = {
  id: string
  name: string
}

type Props =
  | { mode: "create"; page?: undefined; trigger?: React.ReactNode }
  | { mode: "edit"; page: Page; trigger: React.ReactNode }

export function PageFormDialog(props: Props) {
  const router = useRouter()

  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<"form" | "confirm">("form")
  const [isPending, startTransition] = useTransition()

  const initialName = props.mode === "edit" ? props.page.name : ""
  const [name, setName] = useState(initialName)

  const openDialog = () => {
    setStep("form")
    setName(initialName)
    setOpen(true)
  }

  const trimmedName = name.trim()
  const canReview = trimmedName.length > 0

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canReview) return
    setStep("confirm")
  }

  const handleConfirm = () => {
    startTransition(async () => {
      const payload = {
        name: trimmedName,
        agentUserId: null,
        isActive: true,
      }
      const result =
        props.mode === "create"
          ? await createFacebookPage(payload)
          : await updateFacebookPage(props.page.id, payload)

      if (result?.error) {
        toast.error(result.error)
        setStep("form")
        return
      }
      toast.success(props.mode === "create" ? "Page added" : "Page updated")
      setOpen(false)
      router.refresh()
    })
  }

  const trigger = props.trigger ?? (
    <SilverButton type="button" className="gap-1.5 px-3 py-1.5">
      <Plus className="h-3.5 w-3.5" />
      Add New Page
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
            icon={<Globe className="h-4 w-4" />}
            title={
              step === "confirm"
                ? "Confirm Page"
                : props.mode === "create"
                  ? "Add Facebook Page"
                  : "Edit Facebook Page"
            }
            subtitle={
              step === "confirm"
                ? "Review the details before saving."
                : "A Facebook page bringing in players."
            }
            onClose={() => !isPending && setOpen(false)}
          />

          {step === "form" ? (
            <form onSubmit={handleReview} className="space-y-4 p-5">
              <Field label="Name" required hint="e.g. BD Sports Hub">
                <Input
                  value={name}
                  onChange={(e) => setName(capitalizeWords(e.target.value))}
                  placeholder="e.g. BD Sports Hub"
                  autoFocus
                  required
                  disabled={isPending}
                />
              </Field>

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
              <div className="grid grid-cols-1 gap-2">
                <DetailRow label="Page Name" value={trimmedName} />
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
