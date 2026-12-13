"use client"

import { useMemo, useState, useTransition } from "react"
import { formatInTimeZone } from "date-fns-tz"
import { toast } from "sonner"
import { ArrowRight, Loader2, Merge, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { PlayerSearchInput } from "@/components/player-search-input"
import { formatAmount } from "@/lib/format-amount"
import {
  getMergePlayerData,
  mergePlayers,
  type MergePlayerData,
  type MergeTransactionRow,
} from "./actions"

const TZ = "Asia/Dhaka"

function ProfileSummary({
  player,
  onRemove,
  selectedCount,
}: {
  player: MergePlayerData
  onRemove: () => void
  selectedCount?: number
}) {
  return (
    <div className="rounded-md border p-3 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium truncate">{player.name}</p>
          <p className="text-xs text-muted-foreground truncate">
            {player.username ? `@${player.username}` : "no username"}
            {player.facebookPageName ? ` · ${player.facebookPageName}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {player.mergedIntoId && (
            <Badge variant="destructive" className="text-[10px]">
              Merged / deactivated
            </Badge>
          )}
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onRemove}>
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center text-sm">
        <div className="rounded bg-muted/50 p-2">
          <p className="text-xs text-muted-foreground">Deposits</p>
          <p className="font-semibold">{formatAmount(player.allTimeDeposits)}</p>
        </div>
        <div className="rounded bg-muted/50 p-2">
          <p className="text-xs text-muted-foreground">Redeems</p>
          <p className="font-semibold">{formatAmount(player.allTimeRedeems)}</p>
        </div>
        <div className="rounded bg-muted/50 p-2">
          <p className="text-xs text-muted-foreground">Entries</p>
          <p className="font-semibold">
            {selectedCount != null
              ? `${selectedCount}/${player.transactions.length}`
              : player.transactions.length}
          </p>
        </div>
      </div>
    </div>
  )
}

function statusVariant(status: string): "default" | "secondary" | "destructive" | "outline" {
  if (status === "COMPLETED" || status === "PAID") return "default"
  if (status === "DECLINED" || status === "CANCELLED") return "destructive"
  return "secondary"
}

export function MergeClient() {
  const [duplicates, setDuplicates] = useState<MergePlayerData[]>([])
  const [main, setMain] = useState<MergePlayerData | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [loadingSide, setLoadingSide] = useState<"duplicate" | "main" | null>(null)
  const [isPending, startTransition] = useTransition()
  const [isMerging, startMerge] = useTransition()

  const loadPlayer = (side: "duplicate" | "main", playerId: string) => {
    if (side === "duplicate" && (main?.id === playerId || duplicates.some((d) => d.id === playerId))) {
      toast.error("That profile is already selected.")
      return
    }
    if (side === "main" && duplicates.some((d) => d.id === playerId)) {
      toast.error("That profile is already selected as a duplicate.")
      return
    }
    setLoadingSide(side)
    startTransition(async () => {
      const data = await getMergePlayerData(playerId)
      setLoadingSide(null)
      if ("error" in data) {
        toast.error(data.error)
        return
      }
      if (side === "duplicate") {
        setDuplicates((prev) => [...prev, data])
        // Default = auto mode: every entry from the new duplicate is pre-selected.
        setSelected((prev) => {
          const next = new Set(prev)
          for (const t of data.transactions) next.add(t.id)
          return next
        })
      } else {
        setMain(data)
      }
    })
  }

  const removeDuplicate = (playerId: string) => {
    const dup = duplicates.find((d) => d.id === playerId)
    setDuplicates((prev) => prev.filter((d) => d.id !== playerId))
    if (dup) {
      setSelected((prev) => {
        const next = new Set(prev)
        for (const t of dup.transactions) next.delete(t.id)
        return next
      })
    }
  }

  const refresh = async () => {
    const [refreshedDups, mn] = await Promise.all([
      Promise.all(duplicates.map((d) => getMergePlayerData(d.id))),
      main ? getMergePlayerData(main.id) : null,
    ])
    const okDups = refreshedDups.filter((d): d is MergePlayerData => !("error" in d))
    setDuplicates(okDups)
    setSelected(new Set(okDups.flatMap((d) => d.transactions.map((t) => t.id))))
    if (mn && !("error" in mn)) setMain(mn)
  }

  // Combined view, oldest → newest, tagged by source profile.
  const combined = useMemo(() => {
    const rows: (MergeTransactionRow & { sourceName: string; isDuplicate: boolean })[] = [
      ...duplicates.flatMap((d) =>
        d.transactions.map((t) => ({ ...t, sourceName: d.name, isDuplicate: true })),
      ),
      ...(main?.transactions.map((t) => ({ ...t, sourceName: "Main", isDuplicate: false })) ?? []),
    ]
    return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  }, [duplicates, main])

  const duplicateTxCount = duplicates.reduce((sum, d) => sum + d.transactions.length, 0)
  const selectedRows = duplicates.flatMap((d) => d.transactions.filter((t) => selected.has(t.id)))
  const selectedDeposits = selectedRows
    .filter((t) => t.type === "DEPOSIT" && t.status === "COMPLETED")
    .reduce((sum, t) => sum + t.finalAmount, 0)
  const selectedRedeems = selectedRows
    .filter((t) => t.type === "REDEEM" && t.status === "PAID")
    .reduce((sum, t) => sum + t.finalAmount, 0)

  const allSelected = duplicateTxCount > 0 && selected.size === duplicateTxCount

  const canMerge =
    duplicates.length > 0 && !!main && !main.mergedIntoId && selected.size > 0 && !isMerging

  const toggleAll = (checked: boolean) => {
    setSelected(
      checked ? new Set(duplicates.flatMap((d) => d.transactions.map((t) => t.id))) : new Set(),
    )
  }

  const toggleOne = (id: string, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const runMerge = () => {
    if (duplicates.length === 0 || !main) return
    setConfirmOpen(false)
    startMerge(async () => {
      const result = await mergePlayers({
        duplicateIds: duplicates.map((d) => d.id),
        mainId: main.id,
        transactionIds: [...selected],
      })
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(
        `Merge successful — ${result.movedCount} entr${result.movedCount === 1 ? "y" : "ies"} moved to ${main.name}.` +
          (result.deactivatedNames.length > 0
            ? ` Deactivated: ${result.deactivatedNames.join(", ")}.`
            : ""),
      )
      await refresh()
    })
  }

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Merge Duplicates</h1>
        <p className="text-sm text-muted-foreground">
          Move deposit &amp; redeem entries from one or more duplicate profiles into the main
          profile. Cached totals are recalculated from the remaining entries on all sides. Tip:
          you can paste a profile URL or player ID into the search.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Duplicate Profiles (sources)
              {duplicates.length > 0 && (
                <span className="ml-2 font-normal text-muted-foreground">{duplicates.length}</span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <PlayerSearchInput
              scopeAllPages
              placeholder="Search or paste URL/ID to add a duplicate…"
              onSelect={(r) => loadPlayer("duplicate", r.playerId)}
              resultLayout="inline"
            />
            {isPending && loadingSide === "duplicate" && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading profile…
              </div>
            )}
            {duplicates.length === 0 && !(isPending && loadingSide === "duplicate") ? (
              <p className="text-sm text-muted-foreground">
                No duplicates selected. Add one or more profiles to merge from.
              </p>
            ) : (
              duplicates.map((d) => (
                <ProfileSummary
                  key={d.id}
                  player={d}
                  onRemove={() => removeDuplicate(d.id)}
                  selectedCount={d.transactions.filter((t) => selected.has(t.id)).length}
                />
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Main Profile (target)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <PlayerSearchInput
              scopeAllPages
              placeholder="Search or paste URL/ID of the main profile…"
              onSelect={(r) => loadPlayer("main", r.playerId)}
              resultLayout="inline"
            />
            {isPending && loadingSide === "main" ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading profile…
              </div>
            ) : main ? (
              <ProfileSummary player={main} onRemove={() => setMain(null)} />
            ) : (
              <p className="text-sm text-muted-foreground">No profile selected.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {main?.mergedIntoId && (
        <p className="text-sm text-destructive">
          The selected main profile was itself merged away — pick an active profile as the target.
        </p>
      )}

      {(duplicates.length > 0 || main) && (
        <Card>
          <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">
              Combined transactions{" "}
              <span className="font-normal text-muted-foreground">
                ({combined.length} entries, oldest first)
              </span>
            </CardTitle>
            {duplicates.length > 0 && (
              <span className="text-sm text-muted-foreground">
                {selected.size} of {duplicateTxCount} duplicate entries selected
              </span>
            )}
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox
                        checked={allSelected}
                        onCheckedChange={(c) => toggleAll(c === true)}
                        disabled={duplicateTxCount === 0}
                        aria-label="Select all duplicate entries"
                      />
                    </TableHead>
                    <TableHead>Profile</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Wallet / Game</TableHead>
                    <TableHead>Date (BDT)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {combined.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-sm text-muted-foreground py-8">
                        No transactions to show.
                      </TableCell>
                    </TableRow>
                  )}
                  {combined.map((t) => (
                    <TableRow key={t.id} className={!t.isDuplicate ? "opacity-60" : undefined}>
                      <TableCell>
                        {t.isDuplicate && (
                          <Checkbox
                            checked={selected.has(t.id)}
                            onCheckedChange={(c) => toggleOne(t.id, c === true)}
                            aria-label="Select entry"
                          />
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={t.isDuplicate ? "secondary" : "outline"}
                          className="max-w-40 truncate"
                        >
                          {t.sourceName}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {t.type === "DEPOSIT" ? (t.isRedeposit ? "Redeposit" : "Deposit") : "Redeem"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(t.status)} className="text-[10px]">
                          {t.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {formatAmount(t.finalAmount)}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {[t.platformName, t.gameName].filter(Boolean).join(" · ") || "—"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                        {formatInTimeZone(new Date(t.createdAt), TZ, "dd MMM yyyy, hh:mm a")}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              <p className="text-sm text-muted-foreground">
                Selected to move: <span className="font-medium">{formatAmount(selectedDeposits)}</span> deposits,{" "}
                <span className="font-medium">{formatAmount(selectedRedeems)}</span> redeems
                {selectedRows.length > 0 &&
                  " (only completed deposits / paid redeems count toward totals)"}
              </p>
              <Button onClick={() => setConfirmOpen(true)} disabled={!canMerge}>
                {isMerging ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Merge className="h-4 w-4" />
                )}
                Merge Selected Entries
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Merge {selected.size} entries?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <span className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium">
                    {duplicates.map((d) => d.name).join(", ")}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                  <span className="font-medium">{main?.name}</span>
                </span>
                <span className="block">
                  {formatAmount(selectedDeposits)} in deposits and {formatAmount(selectedRedeems)} in
                  redeems will move to the main profile. All profiles&apos; totals are recalculated.
                  {selected.size === duplicateTxCount
                    ? " Every duplicate will be emptied and deactivated."
                    : " Unselected entries stay on their duplicate, which remains active."}
                </span>
                <span className="block">
                  Every moved entry is recorded in the audit log. This runs as a single database
                  transaction — if anything fails, all changes are rolled back.
                </span>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={runMerge}>Merge</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
