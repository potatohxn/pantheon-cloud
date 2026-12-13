import Link from "next/link"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import {
  dhakaDayWindow,
  dhakaRollingWindow,
  getBreakdown,
  type BreakdownAxis,
} from "@/lib/analytics"
import { formatAmount } from "@/lib/format-amount"

const VALID_AXES: BreakdownAxis[] = ["page", "platform", "game", "agent"]
const VALID_RANGES = ["today", "7d", "30d"] as const
type Range = (typeof VALID_RANGES)[number]

const AXIS_LABELS: Record<BreakdownAxis, string> = {
  page: "Facebook page",
  platform: "Payment platform",
  game: "Game",
  agent: "Staff member",
}

export const metadata = { title: "Breakdown" }

export default async function BreakdownPage({
  searchParams,
}: {
  searchParams: Promise<{ axis?: string; range?: string }>
}) {
  const params = await searchParams
  const axis: BreakdownAxis = VALID_AXES.includes(params.axis as BreakdownAxis)
    ? (params.axis as BreakdownAxis)
    : "page"
  const range: Range = VALID_RANGES.includes(params.range as Range)
    ? (params.range as Range)
    : "today"

  const window =
    range === "today"
      ? await dhakaDayWindow(0)
      : range === "7d"
        ? await dhakaRollingWindow(7)
        : await dhakaRollingWindow(30)

  const rows = await getBreakdown(axis, window)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Breakdown — by {AXIS_LABELS[axis]}</h1>
        <p className="text-sm text-muted-foreground">
          Excludes DECLINED rows. Sorted by combined deposit + redeem totals.
        </p>
      </div>

      <div className="flex gap-2 flex-wrap">
        <span className="text-xs text-muted-foreground self-center">Axis:</span>
        {VALID_AXES.map((a) => (
          <Pill key={a} href={`/audit/breakdown?axis=${a}&range=${range}`} active={a === axis}>
            {AXIS_LABELS[a]}
          </Pill>
        ))}
      </div>
      <div className="flex gap-2 flex-wrap">
        <span className="text-xs text-muted-foreground self-center">Range:</span>
        {VALID_RANGES.map((r) => (
          <Pill key={r} href={`/audit/breakdown?axis=${axis}&range=${r}`} active={r === range}>
            {r === "today" ? "Today" : r === "7d" ? "Last 7 days" : "Last 30 days"}
          </Pill>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="rounded-lg border border-dashed p-12 text-center text-muted-foreground">
          No completed transactions in this range.
        </div>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{AXIS_LABELS[axis]}</TableHead>
                <TableHead className="text-right">Deposits</TableHead>
                <TableHead className="text-right">Redeems</TableHead>
                <TableHead className="text-right">Net</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.label}</TableCell>
                  <TableCell className="text-right">
                    <div className="text-green-400">
                      {formatAmount(r.depositTotal)}
                    </div>
                    <Badge variant="outline" className="text-[10px] font-normal">
                      {r.depositCount} txn
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="text-red-400">
                      {formatAmount(r.redeemTotal)}
                    </div>
                    <Badge variant="outline" className="text-[10px] font-normal">
                      {r.redeemCount} txn
                    </Badge>
                  </TableCell>
                  <TableCell
                    className={`text-right font-semibold ${
                      r.net >= 0 ? "text-green-400" : "text-red-400"
                    }`}
                  >
                    {formatAmount(r.net)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}

function Pill({
  href,
  active,
  children,
}: {
  href: string
  active: boolean
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      className={`px-3 py-1 rounded-md border text-xs ${
        active
          ? "bg-primary text-primary-foreground border-primary"
          : "bg-white/5 border-white/10 text-gray-300 hover:bg-white/10"
      }`}
    >
      {children}
    </Link>
  )
}
