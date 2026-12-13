"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { formatInTimeZone } from "date-fns-tz"
import { Eye, Trash2 } from "lucide-react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { formatAmount } from "@/lib/format-amount"
import { TransactionDetailModal } from "@/components/transactions/transaction-detail-modal"
import { cancelDeposit } from "./actions"

export type DepositRow = {
  id: string
  amount: number
  isRedeposit?: boolean
  status: "COMPLETED" | "CANCELLED" | "PENDING" | "APPROVED" | "PAID" | "DECLINED"
  createdAt: Date
  playerName: string
  pageName: string | null
  platformName: string | null
  gameName: string | null
  agentName: string | null
}

export function DepositsTable({
  deposits,
  canCancel,
}: {
  deposits: DepositRow[]
  canCancel: boolean
}) {
  const [isPending, startTransition] = useTransition()
  const [selectedTransactionId, setSelectedTransactionId] = useState<string | null>(
    null,
  )
  const router = useRouter()

  const handleCancel = (id: string, playerName: string, amount: number) => {
    const reason = prompt(
      `Cancel payment of ${formatAmount(amount)} for ${playerName}? Type a reason (≥5 chars):`,
    )
    if (reason === null) return
    startTransition(async () => {
      const result = await cancelDeposit(id, reason)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success("Payment cancelled")
      router.refresh()
    })
  }

  if (deposits.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-12 text-center text-muted-foreground">
        No payments yet.
      </div>
    )
  }

  return (
    <div className="rounded-lg border">
      <div className="grid gap-3 p-3 md:hidden">
        {deposits.map((d) => {
          const cancelled = d.status === "CANCELLED"
          return (
            <div
              key={d.id}
              className={`space-y-3 rounded-lg border p-3 ${cancelled ? "opacity-60" : ""}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{d.playerName}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatInTimeZone(d.createdAt, "Asia/Dhaka", "d MMM, h:mm a")}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="View payment"
                    onClick={() => setSelectedTransactionId(d.id)}
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                  {cancelled ? (
                    <Badge variant="secondary">Cancelled</Badge>
                  ) : canCancel ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Cancel payment"
                      disabled={isPending}
                      onClick={() => handleCancel(d.id, d.playerName, d.amount)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  ) : (
                    <Badge variant="outline">
                      {d.isRedeposit ? "ReDeposit" : "Completed"}
                    </Badge>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-sm">
                <DepositMetric label="Page" value={d.pageName ?? "—"} />
                <DepositMetric label="Game" value={d.gameName ?? "—"} />
                <DepositMetric label="Platform" value={d.platformName ?? "—"} />
                <DepositMetric label="Executive" value={d.agentName ?? "—"} />
              </div>

              <div className="rounded-md bg-muted/40 p-2 text-right">
                <p className="text-[11px] text-muted-foreground">Amount</p>
                <p className={cancelled ? "line-through" : "text-green-400"}>
                  {formatAmount(d.amount)}
                </p>
              </div>
            </div>
          )
        })}
      </div>

      <div className="hidden md:block">
        <Table>
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>Player</TableHead>
            <TableHead>Page</TableHead>
            <TableHead>Game</TableHead>
            <TableHead>Platform</TableHead>
            <TableHead>Executive</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {deposits.map((d) => {
            const cancelled = d.status === "CANCELLED"
            return (
              <TableRow key={d.id} className={cancelled ? "opacity-50" : ""}>
                <TableCell className="text-xs text-muted-foreground">
                  {formatInTimeZone(d.createdAt, "Asia/Dhaka", "d MMM, h:mm a")}
                </TableCell>
                <TableCell className="font-medium">{d.playerName}</TableCell>
                <TableCell className="text-muted-foreground">
                  {d.pageName ?? <span className="italic">—</span>}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {d.gameName ?? <span className="italic">—</span>}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {d.platformName ?? <span className="italic">—</span>}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {d.agentName ?? "—"}
                </TableCell>
                <TableCell
                  className={`text-right ${cancelled ? "line-through" : "text-green-400"}`}
                >
                  {formatAmount(d.amount)}
                </TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="View payment"
                      onClick={() => setSelectedTransactionId(d.id)}
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                    {cancelled ? (
                      <Badge variant="secondary">Cancelled</Badge>
                    ) : canCancel ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Cancel payment"
                        disabled={isPending}
                        onClick={() => handleCancel(d.id, d.playerName, d.amount)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    ) : (
                      <Badge variant="outline">
                        {d.isRedeposit ? "ReDeposit" : "Completed"}
                      </Badge>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
        </Table>
      </div>
      <TransactionDetailModal
        transactionId={selectedTransactionId}
        onClose={() => setSelectedTransactionId(null)}
      />
    </div>
  )
}

function DepositMetric({
  label,
  value,
}: {
  label: string
  value: string
}) {
  return (
    <div className="rounded-md bg-muted/40 p-2">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="mt-0.5 truncate text-sm">{value}</p>
    </div>
  )
}
