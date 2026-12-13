"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { formatInTimeZone } from "date-fns-tz"
import { ExternalLink, Globe, Pencil, Trash2 } from "lucide-react"
import { SilverButton } from "@/components/design/surface"
import { FacebookPageIcon } from "@/components/design/facebook-page-icon"
import { useC } from "@/lib/design/palette"
import {
  DetailRow,
  Modal,
  ModalFooter,
  ModalHeader,
  PageFormDialog,
} from "./page-form-dialog"
import { deleteFacebookPage } from "./actions"

type Page = {
  id: string
  name: string
  createdAt: Date
}

export function PageDetailDialog({
  page,
  onClose,
}: {
  page: Page
  onClose: () => void
}) {
  const C = useC()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const handleDelete = () => {
    startTransition(async () => {
      const result = await deleteFacebookPage(page.id)
      if (result?.error) {
        toast.error(result.error)
        setConfirmingDelete(false)
        return
      }
      toast.success("Page deleted")
      onClose()
      router.refresh()
    })
  }

  return (
    <Modal onDismiss={() => !isPending && onClose()}>
      <ModalHeader
        icon={<Globe className="h-4 w-4" />}
        title="Page details"
        subtitle={
          confirmingDelete
            ? "This action cannot be undone."
            : "View or edit this page."
        }
        onClose={() => !isPending && onClose()}
      />

      <div className="space-y-4 p-5">
        {/* Identity block */}
        <div
          className="flex items-center gap-3 rounded-lg border p-3"
          style={{ background: C.sunken, borderColor: C.border }}
        >
          <FacebookPageIcon size="lg" />
          <div className="min-w-0 flex-1">
            <p
              className="truncate text-base font-semibold"
              style={{ color: C.ink }}
            >
              {page.name}
            </p>
            <p className="mt-0.5 text-xs" style={{ color: C.inkMuted }}>
              Facebook Page
            </p>
          </div>
          <Link
            href={`/facebook-pages/${page.id}`}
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
        <div className="grid grid-cols-1 gap-2">
          <DetailRow
            label="Created"
            value={formatInTimeZone(page.createdAt, "Asia/Dhaka", "d MMM yyyy")}
            sub={formatInTimeZone(page.createdAt, "Asia/Dhaka", "h:mm a")}
          />
        </div>

        {/* Delete confirmation banner */}
        {confirmingDelete && (
          <div
            className="rounded-lg border p-3"
            style={{ background: C.sunken, borderColor: C.border }}
          >
            <p className="text-xs" style={{ color: C.ink }}>
              Delete <span className="font-semibold">{page.name}</span>?
              Transactions or players referencing this page will block the
              delete.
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
            <PageFormDialog
              mode="edit"
              page={page}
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
