"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { Check, Pencil, Trash2, X } from "lucide-react"
import { Textarea } from "@/components/ui/textarea"
import { SilverButton } from "@/components/design/surface"
import { useC } from "@/lib/design/palette"
import { upsertSetting, deleteSetting } from "./actions"

type Setting = {
  key: string
  value: unknown
  updatedAt: Date
}

export function SettingRow({
  setting,
  canEdit,
}: {
  setting: Setting
  canEdit: boolean
}) {
  const C = useC()
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(JSON.stringify(setting.value, null, 2))
  const [isPending, startTransition] = useTransition()

  const handleSave = () => {
    let parsed: unknown
    try {
      parsed = JSON.parse(draft)
    } catch {
      toast.error("Invalid JSON")
      return
    }
    startTransition(async () => {
      const r = await upsertSetting({ key: setting.key, value: parsed })
      if ("error" in r) {
        toast.error(r.error)
        return
      }
      toast.success(`Saved "${setting.key}"`)
      setEditing(false)
      router.refresh()
    })
  }

  const handleDelete = () => {
    if (!confirm(`Delete setting "${setting.key}"?`)) return
    startTransition(async () => {
      const r = await deleteSetting(setting.key)
      if ("error" in r) {
        toast.error(r.error)
        return
      }
      toast.success(`Deleted "${setting.key}"`)
      router.refresh()
    })
  }

  return (
    <div
      className="space-y-2 rounded-lg border p-3"
      style={{ background: C.sunken, borderColor: C.border }}
    >
      <div className="flex items-center justify-between">
        <code className="text-sm font-semibold" style={{ color: C.ink }}>
          {setting.key}
        </code>
        <div className="flex items-center gap-2">
          <span
            className="rounded-full border px-2 py-0.5 text-[10px]"
            style={{ background: C.surface, borderColor: C.border, color: C.inkMuted }}
          >
            updated {new Date(setting.updatedAt).toLocaleDateString()}
          </span>
          {canEdit && !editing && (
            <>
              <SilverButton
                onClick={() => setEditing(true)}
                aria-label="Edit"
                className="h-8 w-8 px-0 py-0"
              >
                <Pencil className="h-4 w-4" />
              </SilverButton>
              <SilverButton
                onClick={handleDelete}
                aria-label="Delete"
                disabled={isPending}
                className="h-8 w-8 px-0 py-0"
              >
                <Trash2 className="h-4 w-4" />
              </SilverButton>
            </>
          )}
          {canEdit && editing && (
            <>
              <SilverButton
                onClick={() => {
                  setDraft(JSON.stringify(setting.value, null, 2))
                  setEditing(false)
                }}
                disabled={isPending}
                aria-label="Cancel"
                className="h-8 w-8 px-0 py-0"
              >
                <X className="h-4 w-4" />
              </SilverButton>
              <SilverButton
                onClick={handleSave}
                disabled={isPending}
                aria-label="Save"
                className="h-8 w-8 px-0 py-0"
              >
                <Check className="h-4 w-4" />
              </SilverButton>
            </>
          )}
        </div>
      </div>
      {editing ? (
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="text-xs"
          rows={Math.min(12, Math.max(4, draft.split("\n").length))}
          disabled={isPending}
        />
      ) : (
        <pre
          className="whitespace-pre-wrap rounded p-2 text-xs"
          style={{ background: C.surface, color: C.inkMuted }}
        >
          {JSON.stringify(setting.value, null, 2)}
        </pre>
      )}
    </div>
  )
}
