"use client"

import { useEffect, useState } from "react"
import { ArrowDownLeft, ArrowUpRight, BarChart3 } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { useC } from "@/lib/design/palette"
import { formatAmount } from "@/lib/format-amount"
import { getPlayerAnalytics, type PlayerAnalytics } from "@/lib/analytics"

const DATE_FMT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "2-digit",
  timeZone: "Asia/Dhaka",
})

export function PlayerAnalyzeDialog({
  playerId,
  playerName,
}: {
  playerId: string
  playerName: string
}) {
  const C = useC()
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0"
          style={{
            color: C.inkMuted,
            background: C.sunken,
            borderColor: C.border,
          }}
        >
          <BarChart3 className="h-4 w-4" />
          <span>Analyze</span>
        </button>
      </DialogTrigger>
      {open && (
        <AnalyzeContent playerId={playerId} playerName={playerName} />
      )}
    </Dialog>
  )
}

function AnalyzeContent({
  playerId,
  playerName,
}: {
  playerId: string
  playerName: string
}) {
  const C = useC()
  const [data, setData] = useState<PlayerAnalytics | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    getPlayerAnalytics(playerId)
      .then((result) => {
        if (active) setData(result)
      })
      .catch(() => {
        if (active) setError("Couldn't load analytics. Try again.")
      })
    return () => {
      active = false
    }
  }, [playerId])

  return (
    <DialogContent
      className="max-w-2xl"
      style={{ background: C.surface, borderColor: C.border }}
    >
      <DialogHeader>
        <div className="flex items-center gap-3">
          <span
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border"
            style={{
              background: C.sunken,
              borderColor: C.border,
              color: C.inkMuted,
            }}
          >
            <BarChart3 className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <DialogTitle
              className="truncate text-lg font-semibold leading-tight"
              style={{ color: C.ink }}
            >
              {playerName}
            </DialogTitle>
          </div>
        </div>
      </DialogHeader>

      {error ? (
        <p className="py-12 text-center text-sm" style={{ color: C.neg }}>
          {error}
        </p>
      ) : !data ? (
        <div className="flex items-center justify-center gap-2 py-16">
          <Spinner className="h-4 w-4" />
          <span className="text-sm" style={{ color: C.inkMuted }}>
            Loading…
          </span>
        </div>
      ) : (
        <AnalyzeBody data={data} />
      )}
    </DialogContent>
  )
}

function AnalyzeBody({ data }: { data: PlayerAnalytics }) {
  const C = useC()
  const lastRedeemDate = data.lastPaidRedeemAt
    ? DATE_FMT.format(new Date(data.lastPaidRedeemAt))
    : null

  return (
    <div className="space-y-6 pt-2">
      {/* Hero — the headline figure in its own raised box. */}
      <div
        className="space-y-2 rounded-xl border p-5"
        style={{
          borderColor: C.border,
          background: C.sunken,
          boxShadow: C.cardShadow,
        }}
      >
        <p
          className="text-xs font-medium uppercase tracking-wide"
          style={{ color: C.inkSubtle }}
        >
          Deposited since last redeem
        </p>
        <p
          className="text-4xl font-semibold tabular-nums leading-none"
          style={{ color: C.ink }}
        >
          {formatAmount(data.depositAfterLastRedeem)}
        </p>
        <p className="text-sm leading-relaxed" style={{ color: C.inkMuted }}>
          {lastRedeemDate ? (
            <>
              Since the last paid redeem of{" "}
              <span className="tabular-nums" style={{ color: C.ink }}>
                {formatAmount(data.lastPaidRedeemAmount)}
              </span>{" "}
              on {lastRedeemDate}.
            </>
          ) : (
            "No paid redeem yet — this is the all-time fresh deposit total."
          )}
        </p>
      </div>

      {/* Period breakdowns — each window as its own list of full-width boxes. */}
      <PeriodSection
        title="Last 7 days"
        deposit={data.depositThisWeek}
        redeem={data.redeemThisWeek}
      />
      <PeriodSection
        title="Last 30 days"
        deposit={data.depositThisMonth}
        redeem={data.redeemThisMonth}
      />
    </div>
  )
}

function PeriodSection({
  title,
  deposit,
  redeem,
}: {
  title: string
  deposit: number
  redeem: number
}) {
  const C = useC()

  return (
    <div className="space-y-2">
      <p
        className="text-xs font-medium uppercase tracking-wide"
        style={{ color: C.inkSubtle }}
      >
        {title}
      </p>

      <div className="space-y-2">
        <MetricBox
          icon={<ArrowDownLeft className="h-4 w-4" />}
          label="Deposit"
          value={deposit}
          valueColor={C.ink}
        />
        <MetricBox
          icon={<ArrowUpRight className="h-4 w-4" />}
          label="Redeem"
          value={redeem}
          valueColor={C.inkMuted}
        />
      </div>
    </div>
  )
}

function MetricBox({
  icon,
  label,
  value,
  valueColor,
}: {
  icon: React.ReactNode
  label: string
  value: number
  valueColor: string
}) {
  const C = useC()
  return (
    <div
      className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3"
      style={{ borderColor: C.border, background: C.sunken }}
    >
      <span
        className="inline-flex items-center gap-2.5 text-sm"
        style={{ color: C.inkMuted }}
      >
        <span
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg"
          style={{ background: C.surface, color: C.inkMuted }}
        >
          {icon}
        </span>
        {label}
      </span>
      <span
        className="text-base font-semibold tabular-nums"
        style={{ color: valueColor }}
      >
        {formatAmount(value)}
      </span>
    </div>
  )
}
