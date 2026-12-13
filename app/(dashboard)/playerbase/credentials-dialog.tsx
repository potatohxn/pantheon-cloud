"use client"

import { useEffect, useState, useTransition } from "react"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Plus, Trash2, Pencil, Check, X, Gamepad2 } from "lucide-react"
import {
  getPlayerCredentials,
  createPlayerCredential,
  updatePlayerCredential,
  deletePlayerCredential,
} from "./actions"

type Game = { id: string; name: string }

type Credential = {
  id: string
  gameId: string
  gameName: string
  gamingUsername: string
  gamingPassword: string | null
}

export function CredentialsDialog({
  playerId,
  playerName,
  games,
  trigger,
  open: controlledOpen,
  onOpenChange,
  initialAddOpen = false,
}: {
  playerId: string
  playerName: string
  games: Game[]
  trigger?: React.ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
  initialAddOpen?: boolean
}) {
  const [internalOpen, setInternalOpen] = useState(false)
  const open = controlledOpen ?? internalOpen
  const setOpen = onOpenChange ?? setInternalOpen
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      {open && (
        <CredentialsDialogContent
          playerId={playerId}
          playerName={playerName}
          games={games}
          initialAddOpen={initialAddOpen}
        />
      )}
    </Dialog>
  )
}

function CredentialsDialogContent({
  playerId,
  playerName,
  games,
  initialAddOpen,
}: {
  playerId: string
  playerName: string
  games: Game[]
  initialAddOpen: boolean
}) {
  const [credentials, setCredentials] = useState<Credential[]>([])
  const [loading, setLoading] = useState(true)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editUsername, setEditUsername] = useState("")
  const [editPassword, setEditPassword] = useState("")
  const [addOpen, setAddOpen] = useState(initialAddOpen)
  const [newGameId, setNewGameId] = useState("")
  const [newUsername, setNewUsername] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  useEffect(() => {
    let cancelled = false
    getPlayerCredentials(playerId)
      .then((data) => {
        if (!cancelled) setCredentials(data)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [playerId])

  const refresh = async () => {
    const data = await getPlayerCredentials(playerId)
    setCredentials(data)
  }

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newGameId || !newUsername.trim()) {
      toast.error("Pick a game and enter the gaming username")
      return
    }
    startTransition(async () => {
      const result = await createPlayerCredential({
        playerId,
        gameId: newGameId,
        gamingUsername: newUsername.trim(),
        gamingPassword: newPassword.trim() || null,
      })
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success("Credential added")
      setAddOpen(false)
      setNewGameId("")
      setNewUsername("")
      setNewPassword("")
      await refresh()
      router.refresh()
    })
  }

  const startEdit = (c: Credential) => {
    setEditingId(c.id)
    setEditUsername(c.gamingUsername)
    setEditPassword(c.gamingPassword ?? "")
  }

  const handleSaveEdit = (id: string) => {
    if (!editUsername.trim()) {
      toast.error("Gaming username is required")
      return
    }
    startTransition(async () => {
      const result = await updatePlayerCredential(id, {
        gamingUsername: editUsername.trim(),
        gamingPassword: editPassword.trim() || null,
      })
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success("Credential updated")
      setEditingId(null)
      await refresh()
      router.refresh()
    })
  }

  const handleDelete = (id: string, gameName: string) => {
    if (!confirm(`Delete credential for "${gameName}"?`)) return
    startTransition(async () => {
      const result = await deletePlayerCredential(id)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success("Credential removed")
      await refresh()
      router.refresh()
    })
  }

  const availableGames = games.filter(
    (g) => !credentials.some((c) => c.gameId === g.id),
  )

  return (
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Gaming credentials — {playerName}</DialogTitle>
          <DialogDescription>
            One row per game. Username is what staff use to pay out redeems.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {loading ? (
            <div className="text-sm text-muted-foreground py-8 text-center">Loading…</div>
          ) : credentials.length === 0 && !addOpen ? (
            <div className="rounded-lg border border-dashed p-8 text-center">
              <Gamepad2 className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
              <p className="text-sm text-muted-foreground">No credentials yet.</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {credentials.map((c) => (
                <li
                  key={c.id}
                  className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  {editingId === c.id ? (
                    <div className="grid flex-1 gap-2 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label className="text-xs">{c.gameName} — username</Label>
                        <Input
                          value={editUsername}
                          onChange={(e) => setEditUsername(e.target.value)}
                          disabled={isPending}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Password (optional)</Label>
                        <Input
                          value={editPassword}
                          onChange={(e) => setEditPassword(e.target.value)}
                          disabled={isPending}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1">
                      <p className="text-sm font-medium">{c.gameName}</p>
                      <p className="text-xs text-muted-foreground ">
                        @{c.gamingUsername}
                        {c.gamingPassword && (
                          <span className="ml-2">· pw: {c.gamingPassword}</span>
                        )}
                      </p>
                    </div>
                  )}

                  <div className="flex w-full justify-end gap-1 sm:w-auto">
                    {editingId === c.id ? (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Save"
                          disabled={isPending}
                          onClick={() => handleSaveEdit(c.id)}
                        >
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Cancel"
                          disabled={isPending}
                          onClick={() => setEditingId(null)}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Edit"
                          onClick={() => startEdit(c)}
                          disabled={isPending}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Delete"
                          disabled={isPending}
                          onClick={() => handleDelete(c.id, c.gameName)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {addOpen ? (
            <form onSubmit={handleAdd} className="rounded-lg border p-3 space-y-3 bg-muted/30">
              <p className="text-sm font-medium">Add credential</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 col-span-2">
                  <Label htmlFor="add-game" className="text-xs">Game</Label>
                  <Select
                    value={newGameId}
                    onValueChange={setNewGameId}
                    disabled={isPending || availableGames.length === 0}
                  >
                    <SelectTrigger id="add-game">
                      <SelectValue
                        placeholder={
                          availableGames.length === 0
                            ? "All games already have credentials"
                            : "Pick a game"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {availableGames.map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="add-username" className="text-xs">Gaming username</Label>
                  <Input
                    id="add-username"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="e.g. monkeyman_42"
                    disabled={isPending}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="add-password" className="text-xs">
                    Password <span className="text-muted-foreground">(optional)</span>
                  </Label>
                  <Input
                    id="add-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    disabled={isPending}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setAddOpen(false)}
                  disabled={isPending}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isPending || !newGameId || !newUsername.trim()}
                >
                  {isPending ? "Adding…" : "Add"}
                </Button>
              </div>
            </form>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAddOpen(true)}
              disabled={availableGames.length === 0 && credentials.length > 0}
            >
              <Plus className="h-4 w-4 mr-2" />
              {availableGames.length === 0 && credentials.length > 0
                ? "All games covered"
                : "Add credential"}
            </Button>
          )}
        </div>
      </DialogContent>
  )
}
