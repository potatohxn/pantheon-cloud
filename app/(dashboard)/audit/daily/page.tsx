import { dhakaRollingWindow, getDailySeries, getOverallTotals } from "@/lib/analytics"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatAmount } from "@/lib/format-amount"

export const metadata = { title: "Daily Series" }

export default async function AuditDailyPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>
}) {
  const { days: daysParam } = await searchParams
  const days = Math.max(1, Math.min(180, Number(daysParam ?? "30") || 30))

  const range = await dhakaRollingWindow(days)
  const [series, totals] = await Promise.all([
    getDailySeries(range),
    getOverallTotals(range),
  ])

  // Reverse: newest day first.
  const sorted = [...series].reverse()
  const max = Math.max(...series.map((s) => Math.max(s.depositTotal, s.redeemTotal)), 1)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Daily series</h1>
        <p className="text-sm text-muted-foreground">
          Last {days} days, Asia/Dhaka boundaries.{" "}
          <span className="text-green-400">{formatAmount(totals.depositTotal)}</span>{" "}
          deposits, <span className="text-red-400">{formatAmount(totals.redeemTotal)}</span>{" "}
          redeems, net{" "}
          <span
            className={`font-semibold ${
              totals.net >= 0 ? "text-green-400" : "text-red-400"
            }`}
          >
            {formatAmount(totals.net)}
          </span>
          .
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Per-day bars</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-1">
            {sorted.slice(0, 30).map((s) => (
              <div key={s.date} className="grid grid-cols-12 items-center gap-2 text-xs">
                <span className="col-span-2 text-muted-foreground">
                  {s.date}
                </span>
                <div className="col-span-5 flex items-center gap-1 justify-end">
                  <span className="text-green-400 text-[10px]">
                    {formatAmount(s.depositTotal)}
                  </span>
                  <div
                    className="h-3 bg-green-500/40 rounded-sm"
                    style={{ width: `${(s.depositTotal / max) * 100}%` }}
                  />
                </div>
                <div className="col-span-5 flex items-center gap-1">
                  <div
                    className="h-3 bg-red-500/40 rounded-sm"
                    style={{ width: `${(s.redeemTotal / max) * 100}%` }}
                  />
                  <span className="text-red-400 text-[10px]">
                    {formatAmount(s.redeemTotal)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date (Dhaka)</TableHead>
              <TableHead className="text-right">Deposits</TableHead>
              <TableHead className="text-right">Redeems</TableHead>
              <TableHead className="text-right">Net</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((s) => (
              <TableRow key={s.date}>
                <TableCell className="">{s.date}</TableCell>
                <TableCell className="text-right text-green-400">
                  {formatAmount(s.depositTotal)}
                </TableCell>
                <TableCell className="text-right text-red-400">
                  {formatAmount(s.redeemTotal)}
                </TableCell>
                <TableCell
                  className={`text-right ${
                    s.net >= 0 ? "text-green-400" : "text-red-400"
                  }`}
                >
                  {formatAmount(s.net)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
