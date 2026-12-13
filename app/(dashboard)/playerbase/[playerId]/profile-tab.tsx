"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { Pencil, Check, X, ExternalLink } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { updatePlayerProfile } from "../actions"

type PlayerProfile = {
  id: string
  name: string
  username: string | null
  facebookUrl: string | null
  instagramUrl: string | null
  pageName: string | null
}

export function ProfileTab({
  player,
  canEdit,
}: {
  player: PlayerProfile
  canEdit: boolean
}) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [facebookUrl, setFacebookUrl] = useState(player.facebookUrl ?? "")
  const [instagramUrl, setInstagramUrl] = useState(player.instagramUrl ?? "")
  const [isPending, startTransition] = useTransition()

  const handleSave = () => {
    startTransition(async () => {
      const r = await updatePlayerProfile(player.id, {
        facebookUrl: facebookUrl.trim() || null,
        instagramUrl: instagramUrl.trim() || null,
      })
      if ("error" in r) {
        toast.error(r.error)
        return
      }
      toast.success("Profile updated")
      setEditing(false)
      router.refresh()
    })
  }

  return (
    <div className="rounded-lg border divide-y">
      <Row label="Name" value={player.name} />
      <Row label="Username" value={player.username ? `@${player.username}` : "—"} />
      <Row label="Facebook Page" value={player.pageName ?? "—"} />
      {editing ? (
        <>
          <div className="p-3 space-y-1">
            <Label htmlFor="fb-url" className="text-xs">Facebook profile URL</Label>
            <Input
              id="fb-url"
              value={facebookUrl}
              onChange={(e) => setFacebookUrl(e.target.value)}
              placeholder="https://facebook.com/..."
              disabled={isPending}
            />
          </div>
          <div className="p-3 space-y-1">
            <Label htmlFor="ig-url" className="text-xs">Instagram profile URL</Label>
            <Input
              id="ig-url"
              value={instagramUrl}
              onChange={(e) => setInstagramUrl(e.target.value)}
              placeholder="https://instagram.com/..."
              disabled={isPending}
            />
          </div>
          <div className="p-3 flex gap-2 justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setFacebookUrl(player.facebookUrl ?? "")
                setInstagramUrl(player.instagramUrl ?? "")
                setEditing(false)
              }}
              disabled={isPending}
            >
              <X className="h-4 w-4 mr-1" />
              Cancel
            </Button>
            <Button size="sm" onClick={handleSave} disabled={isPending}>
              <Check className="h-4 w-4 mr-1" />
              {isPending ? "Saving…" : "Save"}
            </Button>
          </div>
        </>
      ) : (
        <>
          <Row
            label="Facebook profile"
            value={
              player.facebookUrl ? (
                <a
                  href={player.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:underline inline-flex items-center gap-1"
                >
                  Open <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                "—"
              )
            }
          />
          <Row
            label="Instagram profile"
            value={
              player.instagramUrl ? (
                <a
                  href={player.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:underline inline-flex items-center gap-1"
                >
                  Open <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                "—"
              )
            }
          />
          {canEdit && (
            <div className="p-3 flex justify-end">
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                <Pencil className="h-4 w-4 mr-1" />
                Edit URLs
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Row({
  label,
  value,
}: {
  label: string
  value: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-1 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="min-w-0 break-all text-sm sm:text-right">{value}</span>
    </div>
  )
}
