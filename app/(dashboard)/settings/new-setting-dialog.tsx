"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { Plus } from "lucide-react"
import { SilverButton } from "@/components/design/surface"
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
import { Textarea } from "@/components/ui/textarea"
import { upsertSetting } from "./actions"

export function NewSettingDialog() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [key, setKey] = useState("")
  const [valueJson, setValueJson] = useState('""')
  const [isPending, startTransition] = useTransition()

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    let parsed: unknown
    try {
      parsed = JSON.parse(valueJson)
    } catch {
      toast.error("Value must be valid JSON")
      return
    }
    startTransition(async () => {
      const r = await upsertSetting({ key, value: parsed })
      if ("error" in r) {
        toast.error(r.error)
        return
      }
      toast.success(`Saved "${key}"`)
      setOpen(false)
      setKey("")
      setValueJson('""')
      router.refresh()
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <SilverButton className="gap-2 px-4 py-2 text-sm">
          <Plus className="h-4 w-4 mr-2" />
          New Setting
        </SilverButton>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>New setting</DialogTitle>
            <DialogDescription>
              Use dot.notation keys (e.g. <code>whitelist.maxPages</code>). Value is JSON —
              wrap strings in quotes.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="key">Key</Label>
              <Input
                id="key"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="namespace.name"
                required
                disabled={isPending}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="value">Value (JSON)</Label>
              <Textarea
                id="value"
                value={valueJson}
                onChange={(e) => setValueJson(e.target.value)}
                rows={6}
                className="text-xs"
                disabled={isPending}
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <SilverButton
              type="button"
              onClick={() => setOpen(false)}
              disabled={isPending}
              className="py-2 text-sm"
            >
              Cancel
            </SilverButton>
            <SilverButton type="submit" disabled={isPending || !key.trim()} className="py-2 text-sm">
              {isPending ? "Saving…" : "Save"}
            </SilverButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
