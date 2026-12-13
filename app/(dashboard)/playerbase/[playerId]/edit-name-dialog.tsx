"use client"

import { useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { History, Pencil, UserRound } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NUM, useC } from "@/lib/design/palette"
import { editPlayerName, getPlayerNameHistory } from "../actions"

type NameHistoryEntry = {
  id: string
  oldName: string
  newName: string
  changedBy: string
  createdAt: string
}

/**
 * Player avatar. For users with the `player.name.edit` permission it doubles as
 * the rename entry point — a pencil reveals on hover and clicking opens the edit
 * modal. For everyone else it's a plain, non-interactive avatar; history lives
 * on the separate {@link PlayerNameHistoryButton}.
 */
export function PlayerAvatarEditor({
  playerId,
  name,
  canEdit,
}: {
  playerId: string
  name: string
  canEdit: boolean
}) {
  const C = useC()
  const [open, setOpen] = useState(false)

  const avatar = (
    <span
      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
      style={{
        background: C.elevated,
        color: C.elevatedInk,
        boxShadow: C.activeShadow,
      }}
    >
      <UserRound className="h-5 w-5" />
    </span>
  )

  if (!canEdit) return avatar

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Edit player name"
        aria-label="Edit player name"
        className="group relative shrink-0 rounded-lg transition-transform duration-150 ease-out hover:-translate-y-px focus-visible:outline-none focus-visible:-translate-y-px"
      >
        {avatar}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-lg opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
          style={{ background: "rgba(0,0,0,0.55)", color: "#fff" }}
        >
          <Pencil className="h-4 w-4" />
        </span>
      </button>
      {open && (
        <EditNameModal
          playerId={playerId}
          currentName={name}
          canEdit
          onOpenChange={setOpen}
        />
      )}
    </>
  )
}

/**
 * Rewind icon shown to everyone whenever a player has prior name changes. It
 * both signals that history exists and opens a read-only history modal. Renders
 * nothing when there's no history — no dead-end empty modal.
 */
export function PlayerNameHistoryButton({
  playerId,
  name,
  historyCount,
}: {
  playerId: string
  name: string
  historyCount: number
}) {
  const C = useC()
  const [open, setOpen] = useState(false)

  if (historyCount <= 0) return null

  const label = `View name history (${historyCount} change${historyCount === 1 ? "" : "s"})`

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={label}
        aria-label={label}
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-transform duration-150 ease-out hover:-translate-y-px focus-visible:outline-none focus-visible:-translate-y-px"
        style={{ color: C.inkMuted, background: C.sunken, borderColor: C.border }}
      >
        <History className="h-4 w-4" />
      </button>
      {open && (
        <EditNameModal
          playerId={playerId}
          currentName={name}
          canEdit={false}
          onOpenChange={setOpen}
        />
      )}
    </>
  )
}

function EditNameModal({
  playerId,
  currentName,
  canEdit,
  onOpenChange,
}: {
  playerId: string
  currentName: string
  canEdit: boolean
  onOpenChange: (open: boolean) => void
}) {
  const C = useC()
  const router = useRouter()
  const [value, setValue] = useState(currentName)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [history, setHistory] = useState<NameHistoryEntry[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    let cancelled = false
    getPlayerNameHistory(playerId)
      .then((data) => {
        if (!cancelled) setHistory(data)
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [playerId])

  const trimmed = value.trim()
  const isUnchanged = trimmed === currentName.trim()
  const isEmpty = trimmed.length === 0

  const handleConfirmSave = () => {
    startTransition(async () => {
      const result = await editPlayerName(playerId, trimmed)
      if ("error" in result) {
        toast.error(result.error)
        setConfirmOpen(false)
        return
      }
      toast.success("Player name updated")
      setConfirmOpen(false)
      onOpenChange(false)
      router.refresh()
    })
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => {
        // Keep the editor mounted while the confirmation modal is open or a
        // save is in flight — otherwise an outside-interaction close would
        // unmount the AlertDialog mid-action.
        if (!o && !confirmOpen && !isPending) onOpenChange(false)
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{canEdit ? "Edit player name" : "Name history"}</DialogTitle>
          <DialogDescription>
            {canEdit
              ? "Rename this player. Every change is logged with who made it and when."
              : `Past name changes for ${currentName}.`}
          </DialogDescription>
        </DialogHeader>

        {canEdit && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (isEmpty || isUnchanged || isPending) return
              setConfirmOpen(true)
            }}
            className="space-y-2"
          >
            <Label htmlFor="player-name" className="text-xs">
              Name
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id="player-name"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                disabled={isPending}
                autoFocus
                maxLength={120}
              />
              <Button type="submit" disabled={isEmpty || isUnchanged || isPending}>
                Save
              </Button>
            </div>
          </form>
        )}

        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4" style={{ color: C.inkMuted }} />
            <h3 className="text-sm font-semibold" style={{ color: C.ink }}>
              Name history
            </h3>
          </div>
          {historyLoading ? (
            <p className="py-4 text-center text-sm" style={{ color: C.inkSubtle }}>
              Loading…
            </p>
          ) : history.length === 0 ? (
            <p
              className="rounded-lg border border-dashed py-6 text-center text-sm"
              style={{ borderColor: C.border, color: C.inkSubtle }}
            >
              No name changes yet.
            </p>
          ) : (
            <ul className="max-h-56 space-y-2 overflow-y-auto">
              {history.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-lg border p-3"
                  style={{ borderColor: C.border, background: C.sunken }}
                >
                  <p className="text-sm" style={{ color: C.ink }}>
                    <span className="line-through" style={{ color: C.inkSubtle }}>
                      {entry.oldName}
                    </span>
                    <span className="mx-1.5" style={{ color: C.inkSubtle }}>
                      →
                    </span>
                    <span className="font-medium">{entry.newName}</span>
                  </p>
                  <p className="mt-1 text-xs" style={{ color: C.inkMuted }}>
                    {entry.changedBy} ·{" "}
                    <span className={NUM}>
                      {new Date(entry.createdAt).toLocaleString()}
                    </span>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm name change</AlertDialogTitle>
            <AlertDialogDescription>
              Rename “{currentName}” to “{trimmed}”? This will be recorded in the
              player&apos;s name history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                handleConfirmSave()
              }}
              disabled={isPending}
            >
              {isPending ? "Saving…" : "Confirm"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  )
}
