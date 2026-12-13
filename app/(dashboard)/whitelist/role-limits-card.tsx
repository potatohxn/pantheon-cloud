"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { ROLES } from "@/lib/permission-types"
import { updateMaxPagesConfig } from "./actions"

export function RoleLimitsCard({
  initialLimits,
}: {
  initialLimits: Record<string, number>
}) {
  const [limits, setLimits] = useState<Record<string, string>>(
    Object.fromEntries(ROLES.map((r) => [r, String(initialLimits[r] ?? 0)])),
  )
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  const handleSave = () => {
    const parsed: Partial<Record<(typeof ROLES)[number], number>> = {}
    for (const role of ROLES) {
      const n = Number(limits[role])
      if (!Number.isInteger(n) || n < 0) {
        toast.error(`${role} limit must be a non-negative integer`)
        return
      }
      parsed[role] = n
    }
    startTransition(async () => {
      const result = await updateMaxPagesConfig({ limits: parsed })
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success("Role limits saved")
      router.refresh()
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Max pages per role</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {ROLES.map((role) => (
            <div key={role} className="space-y-1">
              <Label htmlFor={`limit-${role}`} className="text-xs">
                {role}
              </Label>
              <Input
                id={`limit-${role}`}
                type="number"
                min="0"
                value={limits[role]}
                onChange={(e) =>
                  setLimits((prev) => ({ ...prev, [role]: e.target.value }))
                }
                disabled={isPending}
              />
            </div>
          ))}
        </div>
        <div className="mt-4 flex justify-end">
          <Button onClick={handleSave} disabled={isPending} size="sm">
            {isPending ? "Saving…" : "Save"}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
