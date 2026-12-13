"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Plus, RefreshCw, Check } from "lucide-react"
import { createPlayer, updatePlayer, generatePlayerUsername } from "./actions"

type Player = {
  id: string
  name: string
  username?: string | null
  facebookPageId: string | null
}

type Page = { id: string; name: string }

const NO_PAGE = "__none__"

type Props = (
  | { mode: "create"; player?: undefined; trigger?: React.ReactNode }
  | { mode: "edit"; player: Player; trigger: React.ReactNode }
) & { pages: Page[] }

export function PlayerFormDialog(props: Props) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(props.mode === "edit" ? props.player.name : "")
  const [username, setUsername] = useState<string | null>(
    props.mode === "edit" ? props.player.username ?? null : null,
  )
  const [siblingCount, setSiblingCount] = useState(0)
  const [facebookPageId, setFacebookPageId] = useState<string>(
    props.mode === "edit" ? props.player.facebookPageId ?? NO_PAGE : NO_PAGE,
  )
  const [isPending, startTransition] = useTransition()
  const [isGenerating, startGenerating] = useTransition()
  const router = useRouter()

  const reset = () => {
    setName("")
    setUsername(null)
    setSiblingCount(0)
    setFacebookPageId(NO_PAGE)
  }

  const canGenerate =
    props.mode === "create" &&
    name.trim().length > 0 &&
    facebookPageId !== NO_PAGE

  const handleGenerate = () => {
    if (!canGenerate) return
    startGenerating(async () => {
      const result = await generatePlayerUsername({
        name: name.trim(),
        facebookPageId,
      })
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      setUsername(result.username)
      setSiblingCount(result.siblingCount)
    })
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (props.mode === "create" && !username) {
      toast.error("Generate a username first")
      return
    }
    const payload = {
      name,
      username,
      facebookPageId: facebookPageId === NO_PAGE ? null : facebookPageId,
    }
    startTransition(async () => {
      const result =
        props.mode === "create"
          ? await createPlayer(payload)
          : await updatePlayer(props.player.id, payload)

      if ("error" in result) {
        toast.error(result.error)
        // Username collision (rare race) — let user regenerate.
        if (props.mode === "create" && result.error.toLowerCase().includes("username")) {
          setUsername(null)
        }
        return
      }
      toast.success(props.mode === "create" ? "Player added" : "Player updated")
      setOpen(false)
      if (props.mode === "create") reset()
      router.refresh()
    })
  }

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next && props.mode === "create") reset()
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {props.trigger ?? (
          <Button>
            <Plus className="h-4 w-4 mr-2" />
            Add Player
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>
              {props.mode === "create" ? "Add Player" : "Edit Player"}
            </DialogTitle>
            <DialogDescription>
              {props.mode === "create"
                ? "Enter name + page, then generate the unique username."
                : "Update the player's profile. Username is fixed."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  if (props.mode === "create") setUsername(null)
                }}
                placeholder="Player name"
                autoFocus
                required
                disabled={isPending}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="page">Facebook Page</Label>
              <Select
                value={facebookPageId}
                onValueChange={(value) => {
                  setFacebookPageId(value)
                  if (props.mode === "create") setUsername(null)
                }}
                disabled={isPending}
              >
                <SelectTrigger id="page">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_PAGE}>— None —</SelectItem>
                  {props.pages.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Username row — generated in create mode, read-only in edit mode. */}
            {props.mode === "create" ? (
              <div className="space-y-2">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <Label htmlFor="username">Username</Label>
                  {siblingCount > 0 && (
                    <span className="text-xs text-yellow-700">
                      {siblingCount} other{siblingCount === 1 ? "" : "s"} share this base
                    </span>
                  )}
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="username"
                    value={username ?? ""}
                    readOnly
                    placeholder={canGenerate ? "Click Generate" : "Enter name + page first"}
                    className={username ? "border-green-500" : ""}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleGenerate}
                    disabled={!canGenerate || isGenerating}
                  >
                    {isGenerating ? (
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    ) : username ? (
                      <RefreshCw className="h-4 w-4" />
                    ) : (
                      <Check className="h-4 w-4" />
                    )}
                    <span className="ml-2">
                      {username ? "Next" : "Generate"}
                    </span>
                  </Button>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Format: <code>FIRLAS-PAGECODE+CL-NN</code> — auto-derived from name + page.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <Label>Username</Label>
                <Input
                  value={props.player.username ?? "—"}
                  readOnly
                  disabled
                />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                isPending ||
                !name.trim() ||
                (props.mode === "create" && !username)
              }
            >
              {isPending ? "Saving…" : props.mode === "create" ? "Add" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
