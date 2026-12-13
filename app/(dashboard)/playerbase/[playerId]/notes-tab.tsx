"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { formatInTimeZone } from "date-fns-tz"
import { Plus, Trash2, MessageSquare } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { addPlayerNote, deletePlayerNote } from "../actions"

type Note = {
  id: string
  body: string
  createdAt: Date
  authorUsername: string
}

export function NotesTab({
  playerId,
  notes,
  canDelete,
}: {
  playerId: string
  notes: Note[]
  canDelete: boolean
}) {
  const router = useRouter()
  const [adding, setAdding] = useState(false)
  const [text, setText] = useState("")
  const [isPending, startTransition] = useTransition()

  const handleAdd = () => {
    if (!text.trim()) {
      toast.error("Note can't be empty")
      return
    }
    startTransition(async () => {
      const r = await addPlayerNote(playerId, text)
      if (r && "error" in r && r.error) {
        toast.error(r.error)
        return
      }
      toast.success("Note added")
      setText("")
      setAdding(false)
      router.refresh()
    })
  }

  const handleDelete = (noteId: string) => {
    if (!confirm("Delete this note?")) return
    startTransition(async () => {
      const r = await deletePlayerNote(noteId, playerId)
      if (r && "error" in r && r.error) {
        toast.error(r.error)
        return
      }
      toast.success("Note deleted")
      router.refresh()
    })
  }

  return (
    <div className="space-y-4">
      {adding ? (
        <div className="rounded-lg border p-3 space-y-2 bg-muted/30">
          <Label htmlFor="note">New note</Label>
          <Textarea
            id="note"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            placeholder="What should the team know about this player?"
            disabled={isPending}
          />
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setAdding(false)
                setText("")
              }}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button size="sm" onClick={handleAdd} disabled={isPending || !text.trim()}>
              {isPending ? "Adding…" : "Add note"}
            </Button>
          </div>
        </div>
      ) : (
        <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4 mr-1" />
          Add note
        </Button>
      )}

      {notes.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center">
          <MessageSquare className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
          <p className="text-sm text-muted-foreground">No notes yet.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {notes.map((n) => (
            <li key={n.id} className="rounded-lg border p-3">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-muted-foreground">
                  <span className="">{n.authorUsername}</span> ·{" "}
                  {formatInTimeZone(n.createdAt, "Asia/Dhaka", "d MMM yyyy, h:mm a")}
                </span>
                {canDelete && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Delete note"
                    disabled={isPending}
                    onClick={() => handleDelete(n.id)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                )}
              </div>
              <p className="text-sm whitespace-pre-wrap">{n.body}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
