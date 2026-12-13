"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { formatInTimeZone } from "date-fns-tz"
import { Gamepad2, Pencil, Trash2 } from "lucide-react"
import { SilverButton } from "@/components/design/surface"
import { NUM, useC } from "@/lib/design/palette"
import {
  DetailRow,
  GameFormDialog,
  Modal,
  ModalFooter,
  ModalHeader,
} from "./game-form-dialog"
import { deleteGame } from "./actions"

type Game = {
  id: string
  name: string
  createdAt: Date
}

export function GameDetailDialog({
  game,
  onClose,
}: {
  game: Game
  onClose: () => void
}) {
  const C = useC()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const initials = getInitials(game.name)

  const handleDelete = () => {
    startTransition(async () => {
      const result = await deleteGame(game.id)
      if (result?.error) {
        toast.error(result.error)
        setConfirmingDelete(false)
        return
      }
      toast.success("Game deleted")
      onClose()
      router.refresh()
    })
  }

  return (
    <Modal onDismiss={() => !isPending && onClose()}>
      <ModalHeader
        icon={<Gamepad2 className="h-4 w-4" />}
        title="Game details"
        subtitle={
          confirmingDelete
            ? "This action cannot be undone."
            : "View or edit this game."
        }
        onClose={() => !isPending && onClose()}
      />

      <div className="space-y-4 p-5">
        {/* Identity block */}
        <div
          className="flex items-center gap-3 rounded-lg border p-3"
          style={{ background: C.sunken, borderColor: C.border }}
        >
          <span
            className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm ${NUM}`}
            style={{
              background: C.elevated,
              color: C.elevatedInk,
              boxShadow: C.activeShadow,
            }}
          >
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <p
              className="truncate text-base font-semibold"
              style={{ color: C.ink }}
            >
              {game.name}
            </p>
            <p className="mt-0.5 text-xs" style={{ color: C.inkMuted }}>
              Game
            </p>
          </div>
        </div>

        {/* Details grid */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <DetailRow
            label="Created"
            value={formatInTimeZone(game.createdAt, "Asia/Dhaka", "d MMM yyyy")}
            sub={formatInTimeZone(game.createdAt, "Asia/Dhaka", "h:mm a")}
          />
        </div>

        {/* Delete confirmation banner */}
        {confirmingDelete && (
          <div
            className="rounded-lg border p-3"
            style={{ background: C.sunken, borderColor: C.border }}
          >
            <p className="text-xs" style={{ color: C.ink }}>
              Delete <span className="font-semibold">{game.name}</span>?
              Transactions referencing this game will block the delete.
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
            <GameFormDialog
              mode="edit"
              game={game}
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

function getInitials(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9 ]/g, " ").trim()
  if (!cleaned) return "—"
  const parts = cleaned.split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}
