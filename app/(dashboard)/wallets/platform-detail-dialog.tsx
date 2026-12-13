"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { formatInTimeZone } from "date-fns-tz"
import { ExternalLink, Layers, Pencil, Trash2, Wallet } from "lucide-react"
import { SilverButton } from "@/components/design/surface"
import { WalletIcon } from "@/components/design/wallet-icon"
import { useC } from "@/lib/design/palette"
import {
  DetailRow,
  Modal,
  ModalFooter,
  ModalHeader,
  PlatformFormDialog,
} from "./platform-form-dialog"
import { deletePaymentPlatform, updatePaymentPlatform } from "./actions"

type Kind = "service" | "account"

type Platform = {
  id: string
  name: string
  address: string | null
  isActive: boolean
  createdAt: Date
  parentId: string | null
  createdByName: string | null
}

type ServiceOption = { id: string; name: string }

export function PlatformDetailDialog({
  platform,
  kind,
  services,
  serviceName,
  onClose,
}: {
  platform: Platform
  kind: Kind
  services: ServiceOption[]
  serviceName: string | null
  onClose: () => void
}) {
  const C = useC()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const noun = kind === "account" ? "Wallet" : "Service"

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
      toast.success(platform.isActive ? `${noun} deactivated` : `${noun} activated`)
      onClose()
      router.refresh()
    })
  }

  const handleDelete = () => {
    startTransition(async () => {
      const result = await deletePaymentPlatform(platform.id)
      if (result?.error) {
        toast.error(result.error)
        setConfirmingDelete(false)
        return
      }
      toast.success(`${noun} deleted`)
      onClose()
      router.refresh()
    })
  }

  return (
    <Modal onDismiss={() => !isPending && onClose()}>
      <ModalHeader
        icon={kind === "account" ? <Wallet className="h-4 w-4" /> : <Layers className="h-4 w-4" />}
        title={`${noun} details`}
        subtitle={
          confirmingDelete
            ? "This action cannot be undone."
            : "View, edit, or change status."
        }
        onClose={() => !isPending && onClose()}
      />

      <div className="space-y-4 p-5">
        {/* Identity block */}
        <div
          className="flex items-center gap-3 rounded-lg border p-3"
          style={{ background: C.sunken, borderColor: C.border }}
        >
          <WalletIcon
            name={platform.name}
            parentName={serviceName}
            size="lg"
          />
          <div className="min-w-0 flex-1">
            <p
              className="truncate text-base font-semibold"
              style={{ color: C.ink }}
            >
              {platform.name}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
              <span
                className="inline-flex items-center gap-1.5"
                style={{ color: platform.isActive ? C.pos : C.inkMuted }}
              >
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{
                    background: platform.isActive ? C.pos : C.inkSubtle,
                  }}
                />
                {platform.isActive ? "Active" : "Inactive"}
              </span>
              <span style={{ color: C.inkSubtle }}>•</span>
              <span style={{ color: C.inkMuted }}>
                {kind === "account" ? "Wallet" : "Service"}
              </span>
            </div>
          </div>
          <Link
            href={`/wallets/${platform.id}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open profile in new tab"
            title="Open profile in new tab"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0"
            style={{
              background: C.elevated,
              color: C.elevatedInk,
              boxShadow: C.activeShadow,
            }}
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Details grid */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {kind === "account" && (
            <DetailRow
              label="Service"
              value={
                serviceName ? (
                  <span className="inline-flex items-center gap-2">
                    <WalletIcon name={serviceName} size="sm" />
                    <span>{serviceName}</span>
                  </span>
                ) : (
                  "—"
                )
              }
            />
          )}
          {kind === "account" && platform.address && (
            <DetailRow label="Address" value={platform.address} />
          )}
          <DetailRow
            label="Created"
            value={formatInTimeZone(
              platform.createdAt,
              "Asia/Dhaka",
              "d MMM yyyy",
            )}
            sub={formatInTimeZone(
              platform.createdAt,
              "Asia/Dhaka",
              "h:mm a",
            )}
          />
          <DetailRow
            label="Created by"
            value={platform.createdByName ?? "Unknown"}
          />
        </div>

        {/* Delete confirmation banner */}
        {confirmingDelete && (
          <div
            className="rounded-lg border p-3"
            style={{ background: C.sunken, borderColor: C.border }}
          >
            <p className="text-xs" style={{ color: C.ink }}>
              Delete <span className="font-semibold">{platform.name}</span>?
              Transactions referencing this {noun.toLowerCase()} will block the
              delete — deactivate it instead in that case.
            </p>
          </div>
        )}
      </div>

      <ModalFooter>
        {confirmingDelete ? (
          <>
            <SilverButton
              type="button"
              onClick={() => setConfirmingDelete(false)}
              disabled={isPending}
              className="px-4 py-2 text-sm"
            >
              Cancel
            </SilverButton>
            <SilverButton
              type="button"
              onClick={handleDelete}
              disabled={isPending}
              className="gap-1.5 px-4 py-2 text-sm"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {isPending ? "Deleting…" : "Delete"}
            </SilverButton>
          </>
        ) : (
          <>
            <SilverButton
              type="button"
              onClick={() => setConfirmingDelete(true)}
              disabled={isPending}
              className="gap-1.5 px-3 py-2 text-sm"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </SilverButton>
            <SilverButton
              type="button"
              onClick={handleToggleActive}
              disabled={isPending}
              className="px-3 py-2 text-sm"
            >
              {isPending
                ? "Updating…"
                : platform.isActive
                  ? "Deactivate"
                  : "Activate"}
            </SilverButton>
            <PlatformFormDialog
              mode="edit"
              kind={kind}
              platform={platform}
              services={services}
              trigger={
                <SilverButton
                  type="button"
                  className="gap-1.5 px-3 py-2 text-sm"
                  disabled={isPending}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </SilverButton>
              }
            />
          </>
        )}
      </ModalFooter>
    </Modal>
  )
}
