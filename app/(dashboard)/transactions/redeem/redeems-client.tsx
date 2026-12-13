"use client"

import { useEffect, useMemo, useRef, useState, useTransition } from "react"
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  Clock3,
  Lock,
  RefreshCw,
  Search,
  Users,
  X,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { FacebookPageIcon } from "@/components/design/facebook-page-icon"
import {
  Banner,
  FlatCard,
  SilverButton,
} from "@/components/design/surface"
import { NUM, useC } from "@/lib/design/palette"
import { formatAmount } from "@/lib/format-amount"
import { usePusher } from "@/lib/pusher-client"
import {
  channels,
  events,
  type LockChangedPayload,
  type RedeemChangedPayload,
  type RealtimeRedeem,
} from "@/lib/pusher-events"
import {
  acquireLock,
  breakLock,
  releaseLock,
  type LockType,
} from "@/lib/redeem-locks"
import { RedeemCard } from "@/components/redeem-management/redeem-card"
import { RedeemDetailModal, type Panel } from "./redeem-detail-modal"
import type { PermissionKey } from "@/lib/permission-types"

export type QueueKind = "pending" | "approved" | "completed"
type Status = "PENDING" | "APPROVED" | "PAID" | "DECLINED"

export type RedeemRow = {
  id: string
  amount: number
  status: Status
  createdAt: Date
  approvedAt: Date | null
  paidAt: Date | null
  playerName: string
  playerUsername: string | null
  pageId: string | null
  pageName: string | null
  gameName: string | null
  platformName: string | null
  agentName: string | null
  lockUserId: string | null
  lockHolder: string | null
  lockCreatedAt: Date | null
}

type Platform = {
  id: string
  name: string
  address: string | null
  parentId: string | null
  parentName: string | null
}
type FacebookPage = { id: string; name: string }
type CurrentUser = { id: string; username: string; role: string }
type Selection = { id: string; panel: Panel }

function lockTypeForQueue(queue: QueueKind): LockType | null {
  if (queue === "pending") return "pending"
  if (queue === "approved") return "approved"
  return null
}

function queueCopy(queue: QueueKind) {
  if (queue === "pending") {
    return {
      sectionTitle: "Pending Payouts",
      emptyTitle: "No pending payouts found",
      emptyCopy: "New payout requests will appear here automatically.",
    }
  }
  if (queue === "approved") {
    return {
      sectionTitle: "Approved Payouts",
      emptyTitle: "No Approved Payouts",
      emptyCopy: "All approved payouts have been completed or there are none pending.",
    }
  }
  return {
    sectionTitle: "Completed Payouts",
    emptyTitle: "No Completed Payouts",
    emptyCopy: "No payouts have been completed today or yesterday.",
  }
}

function queueStatus(queue: QueueKind): Status {
  if (queue === "pending") return "PENDING"
  if (queue === "approved") return "APPROVED"
  return "PAID"
}

function redeemFromRealtime(redeem: RealtimeRedeem): RedeemRow {
  return {
    ...redeem,
    createdAt: new Date(redeem.createdAt),
    approvedAt: redeem.approvedAt ? new Date(redeem.approvedAt) : null,
    paidAt: redeem.paidAt ? new Date(redeem.paidAt) : null,
    lockUserId: null,
    lockHolder: null,
    lockCreatedAt: null,
  }
}

function sortRedeems(queue: QueueKind, rows: RedeemRow[]) {
  const timestamp = (redeem: RedeemRow) => {
    if (queue === "approved") {
      return redeem.approvedAt?.getTime() ?? redeem.createdAt.getTime()
    }
    if (queue === "completed") {
      return redeem.paidAt?.getTime() ?? redeem.createdAt.getTime()
    }
    return redeem.createdAt.getTime()
  }

  // Completed is an audit history (newest first); the pending/approved work
  // queues are FIFO — oldest on top, latest on the bottom.
  const direction = queue === "completed" ? -1 : 1
  return [...rows].sort(
    (left, right) => direction * (timestamp(left) - timestamp(right)),
  )
}

export function RedeemsClient({
  queue,
  title,
  subtitle,
  redeems,
  platforms,
  user,
  permissions,
  realtimeEnabled,
  facebookPages,
  whitelistedPageIds,
}: {
  queue: QueueKind
  title: string
  subtitle: string
  redeems: RedeemRow[]
  platforms: Platform[]
  user: CurrentUser
  permissions: Record<PermissionKey, boolean>
  realtimeEnabled: boolean
  facebookPages: FacebookPage[]
  whitelistedPageIds: string[]
}) {
  const C = useC()
  const router = useRouter()
  const { isConnected, reconnectVersion, subscribe } = usePusher()
  const [selection, setSelection] = useState<Selection | null>(null)
  const [liveRedeems, setLiveRedeems] = useState(redeems)
  const [showWhitelistedOnly, setShowWhitelistedOnly] = useState(
    queue !== "completed",
  )
  const [selectedFacebookPage, setSelectedFacebookPage] =
    useState<FacebookPage | null>(null)
  const [facebookPageSearchTerm, setFacebookPageSearchTerm] = useState("")
  const [showFacebookPageDropdown, setShowFacebookPageDropdown] =
    useState(false)
  const [processingLockId, setProcessingLockId] = useState<string | null>(null)
  const [, startTransition] = useTransition()
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const refreshMaxWaitRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lockType = lockTypeForQueue(queue)
  const copy = queueCopy(queue)

  useEffect(() => {
    // Server Component props are the authoritative resync after router.refresh().
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLiveRedeems(redeems)
  }, [redeems])

  useEffect(() => {
    if (!realtimeEnabled) return
    // Authoritative backstop. The instant UI update comes from the Pusher
    // payload (setLiveRedeems below); this only re-syncs anything the payload
    // didn't carry (e.g. a field/feature not in RealtimeRedeem). Heavily
    // debounced + max-wait capped so a burst of redeem events collapses into at
    // most one full refresh — instead of one per event per viewer.
    const REFRESH_DEBOUNCE_MS = 2500
    const REFRESH_MAX_WAIT_MS = 10000
    const doRefresh = () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current)
      if (refreshMaxWaitRef.current) clearTimeout(refreshMaxWaitRef.current)
      refreshTimerRef.current = null
      refreshMaxWaitRef.current = null
      router.refresh()
    }
    const scheduleRefresh = () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current)
      refreshTimerRef.current = setTimeout(doRefresh, REFRESH_DEBOUNCE_MS)
      if (!refreshMaxWaitRef.current) {
        refreshMaxWaitRef.current = setTimeout(doRefresh, REFRESH_MAX_WAIT_MS)
      }
    }
    const redeemChannel = subscribe(channels.redeems)
    // The completed queue has no locks — only pending/approved subscribe to it.
    const lockChannel = lockType ? subscribe(channels.locks) : null
    const lockEvent =
      queue === "pending"
        ? events.pendingLockChanged
        : events.approvedLockChanged

    const handleLockChange = (payload: LockChangedPayload) => {
      if (payload.lockType === lockType && payload.transactionId) {
        setLiveRedeems((current) =>
          current.map((redeem) =>
            redeem.id === payload.transactionId
              ? {
                  ...redeem,
                  lockUserId: payload.lock?.userId ?? null,
                  lockHolder: payload.lock?.holder ?? null,
                  lockCreatedAt: payload.lock?.createdAt
                    ? new Date(payload.lock.createdAt)
                    : null,
                }
              : redeem,
          ),
        )
      }
      // No backstop refresh for lock changes — the payload above carries the
      // full lock state, so locks (and the per-minute stale-lock cron) update
      // live at zero server cost.
    }

    const handleRedeemChange = (payload: RedeemChangedPayload) => {
      setLiveRedeems((current) => {
        const existing = current.find((r) => r.id === payload.transactionId)
        const withoutUpdatedRedeem = current.filter(
          (redeem) => redeem.id !== payload.transactionId,
        )
        if (!payload.redeem || payload.redeem.status !== queueStatus(queue)) {
          return withoutUpdatedRedeem
        }
        const incoming = redeemFromRealtime(payload.redeem)
        // The redeem payload carries no lock fields. For a row already in this
        // queue, keep its live lock state so an in-place status change doesn't
        // momentarily show a still-locked redeem as unlocked (we removed the
        // per-event lock refresh that used to correct this).
        const next = existing
          ? {
              ...incoming,
              lockUserId: existing.lockUserId,
              lockHolder: existing.lockHolder,
              lockCreatedAt: existing.lockCreatedAt,
            }
          : incoming
        return sortRedeems(queue, [next, ...withoutUpdatedRedeem])
      })
      scheduleRefresh()
    }

    if (lockType) lockChannel?.bind(lockEvent, handleLockChange)
    redeemChannel?.bind(events.redeemChanged, handleRedeemChange)

    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current)
      if (refreshMaxWaitRef.current) clearTimeout(refreshMaxWaitRef.current)
      if (lockType) lockChannel?.unbind(lockEvent, handleLockChange)
      redeemChannel?.unbind(events.redeemChanged, handleRedeemChange)
    }
  }, [lockType, queue, realtimeEnabled, router, subscribe])

  useEffect(() => {
    if (!realtimeEnabled || reconnectVersion === 0) return
    router.refresh()
  }, [realtimeEnabled, reconnectVersion, router])

  const filteredFacebookPages = useMemo(() => {
    if (facebookPageSearchTerm.trim().length < 2) return []
    const term = facebookPageSearchTerm.trim().toLowerCase()
    return facebookPages.filter((page) => page.name.toLowerCase().includes(term))
  }, [facebookPageSearchTerm, facebookPages])

  const filteredRedeems = useMemo(() => {
    return liveRedeems.filter((redeem) => {
      if (
        showWhitelistedOnly &&
        (!redeem.pageId || !whitelistedPageIds.includes(redeem.pageId))
      ) {
        return false
      }
      if (selectedFacebookPage && redeem.pageId !== selectedFacebookPage.id) {
        return false
      }
      return true
    })
  }, [
    liveRedeems,
    selectedFacebookPage,
    showWhitelistedOnly,
    whitelistedPageIds,
  ])

  const selfLockedRedeems = useMemo(
    () => liveRedeems.filter((redeem) => redeem.lockUserId === user.id),
    [liveRedeems, user.id],
  )

  const approvedTotal = useMemo(
    () =>
      filteredRedeems.reduce((total, redeem) => total + redeem.amount, 0),
    [filteredRedeems],
  )

  const handleLockToggle = (redeem: RedeemRow) => {
    if (!lockType) return
    const isOwnLock = redeem.lockUserId === user.id
    const canForceUnlock = permissions["redeem.force_unlock"]
    if (redeem.lockUserId && !isOwnLock && !canForceUnlock) return

    setProcessingLockId(redeem.id)
    startTransition(async () => {
      try {
        const result =
          !redeem.lockUserId
            ? await acquireLock(redeem.id, lockType)
            : isOwnLock
              ? await releaseLock(redeem.id, lockType)
              : await breakLock(redeem.id, lockType)

        if ("error" in result) {
          toast.error(result.error)
          return
        }

        if (!redeem.lockUserId) toast.success("Payout locked for 30 minutes")
        else if (isOwnLock) toast.success("Payout unlocked")
        else toast.success("Payout force unlocked")
        setLiveRedeems((current) =>
          current.map((row) =>
            row.id === redeem.id
              ? !redeem.lockUserId
                ? {
                    ...row,
                    lockUserId: user.id,
                    lockHolder: user.username,
                    lockCreatedAt: new Date(),
                  }
                : {
                    ...row,
                    lockUserId: null,
                    lockHolder: null,
                    lockCreatedAt: null,
                  }
              : row,
          ),
        )
        router.refresh()
      } finally {
        setProcessingLockId(null)
      }
    })
  }

  const openRedeem = (id: string, panel: Panel = "main") => {
    setSelection({ id, panel })
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <QueueHeader
        title={title}
        subtitle={subtitle}
      />

      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <SilverButton
            pressed={showWhitelistedOnly}
            onClick={() => setShowWhitelistedOnly((value) => !value)}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: showWhitelistedOnly ? C.pos : C.inkSubtle }}
            />
            Whitelisted Pages Only
          </SilverButton>
          <SilverButton onClick={() => router.refresh()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </SilverButton>
          {realtimeEnabled && <LiveButton connected={isConnected} />}
          {(queue === "approved" || queue === "pending") && (
            <SilverButton type="button" className="pointer-events-none">
              <Banknote className="h-3.5 w-3.5" />
              <span className={NUM}>{formatAmount(approvedTotal)}</span>
            </SilverButton>
          )}
        </div>

        <SearchPanel
          selectedFacebookPage={selectedFacebookPage}
          facebookPageSearchTerm={facebookPageSearchTerm}
          showFacebookPageDropdown={showFacebookPageDropdown}
          filteredFacebookPages={filteredFacebookPages}
          onSearchChange={(value) => {
            setFacebookPageSearchTerm(value)
            setShowFacebookPageDropdown(value.trim().length >= 2)
          }}
          onSelect={(page) => {
            setSelectedFacebookPage(page)
            setFacebookPageSearchTerm(page.name)
            setShowFacebookPageDropdown(false)
          }}
          onClear={() => {
            setSelectedFacebookPage(null)
            setFacebookPageSearchTerm("")
            setShowFacebookPageDropdown(false)
          }}
        />

        {queue === "pending" && (
          <FlatCard
            title={`Locked Payouts (${selfLockedRedeems.length})`}
            icon={<Users className="h-4 w-4" />}
          >
            {selfLockedRedeems.length === 0 ? (
              <div className="py-2 text-center">
                <Lock
                  className="mx-auto mb-2 h-8 w-8"
                  style={{ color: C.inkSubtle }}
                />
                <p className="text-sm" style={{ color: C.inkMuted }}>
                  You have no locked payouts at the moment.
                </p>
                <p className="mt-1 text-xs" style={{ color: C.inkSubtle }}>
                  Lock payouts from the pending section to work on them exclusively.
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {selfLockedRedeems.map((redeem) => (
                  <button
                    key={redeem.id}
                    className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-transform hover:-translate-y-px"
                    style={{
                      background: C.elevated,
                      boxShadow: C.activeShadow,
                      color: C.ink,
                    }}
                    onClick={() => openRedeem(redeem.id)}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: C.pos }}
                    />
                    <span className="max-w-[150px] truncate">
                      {redeem.playerName}
                    </span>
                    <span
                      className="ml-1 text-[11px] font-medium tabular-nums"
                      style={{ color: C.ink }}
                    >
                      {formatAmount(redeem.amount)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </FlatCard>
        )}

        {showWhitelistedOnly && whitelistedPageIds.length === 0 && (
          <Banner tone="neg" icon={<AlertCircle className="h-4 w-4" />}>
            <span className="font-medium">No Whitelisted Pages.</span>{" "}
            You do not have access to any Facebook pages yet. Ask an administrator
            to add pages to your whitelist.
          </Banner>
        )}

        <FlatCard
          title={`${copy.sectionTitle} (${filteredRedeems.length})`}
          icon={
            queue === "pending" ? (
              <Clock3 className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )
          }
        >
          {filteredRedeems.length === 0 ? (
            <div className="py-8 text-center">
              {queue === "pending" ? (
                <Clock3
                  className="mx-auto mb-3 h-12 w-12"
                  style={{ color: C.inkSubtle }}
                />
              ) : (
                <CheckCircle2
                  className="mx-auto mb-3 h-12 w-12"
                  style={{ color: C.inkSubtle }}
                />
              )}
              <h3 className="mb-2 text-lg font-medium" style={{ color: C.inkMuted }}>
                {copy.emptyTitle}
              </h3>
              <p className="text-sm" style={{ color: C.inkSubtle }}>
                {queue === "pending" && showWhitelistedOnly
                  ? "Try disabling the whitelist filter or check back later."
                  : copy.emptyCopy}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredRedeems.map((redeem) => {
                const isOwnLock = redeem.lockUserId === user.id
                const lockedByOther = !!redeem.lockUserId && !isOwnLock
                return (
                  <RedeemCard
                    key={redeem.id}
                    redeem={redeem}
                    queue={queue}
                    isOwnLock={isOwnLock}
                    lockedByOther={lockedByOther}
                    canForceUnlock={
                      lockedByOther && permissions["redeem.force_unlock"]
                    }
                    processingLockId={processingLockId}
                    canApprove={permissions["redeem.approve"]}
                    canPay={permissions["redeem.pay"]}
                    canDecline={permissions["redeem.decline"]}
                    canReverse={permissions["redeem.reverse"]}
                    onOpen={openRedeem}
                    onLockToggle={handleLockToggle}
                  />
                )
              })}
            </div>
          )}
        </FlatCard>
      </div>

      <RedeemDetailModal
        transactionId={selection?.id ?? null}
        initialPanel={selection?.panel ?? "main"}
        onClose={() => setSelection(null)}
        platforms={platforms}
        user={user}
        permissions={permissions}
      />
    </div>
  )
}

function QueueHeader({
  title,
  subtitle,
}: {
  title: string
  subtitle: string
}) {
  const C = useC()
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <h1 className="text-2xl font-semibold tracking-tight" style={{ color: C.ink }}>
        {title}
      </h1>
      <p className="text-sm" style={{ color: C.inkMuted }}>
        {subtitle}
      </p>
    </div>
  )
}

function LiveButton({ connected }: { connected: boolean }) {
  const C = useC()
  return (
    <SilverButton
      type="button"
      className="pointer-events-none min-w-[84px]"
      title={connected ? "Live connection active" : "Live connection unavailable"}
    >
      <span
        className="h-2 w-2 rounded-full"
        style={{ background: connected ? C.pos : C.inkSubtle }}
      />
      {connected ? "Live" : "Not Live"}
    </SilverButton>
  )
}

function SearchPanel({
  selectedFacebookPage,
  facebookPageSearchTerm,
  showFacebookPageDropdown,
  filteredFacebookPages,
  onSearchChange,
  onSelect,
  onClear,
}: {
  selectedFacebookPage: FacebookPage | null
  facebookPageSearchTerm: string
  showFacebookPageDropdown: boolean
  filteredFacebookPages: FacebookPage[]
  onSearchChange: (value: string) => void
  onSelect: (page: FacebookPage) => void
  onClear: () => void
}) {
  const C = useC()

  return (
    <FlatCard
      title="Search Payouts by Facebook Page"
      icon={<Search className="h-4 w-4" />}
    >
      {selectedFacebookPage ? (
        <div
          className="flex items-center justify-between gap-3 rounded-lg border p-3"
          style={{ background: C.sunken, borderColor: C.border }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <FacebookPageIcon size="md" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium" style={{ color: C.ink }}>
                {selectedFacebookPage.name}
              </p>
              <p className="text-xs" style={{ color: C.inkMuted }}>
                Selected Facebook Page
              </p>
            </div>
          </div>
          <SilverButton onClick={onClear}>
            Change
            <X className="h-3 w-3" />
          </SilverButton>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="relative">
            <Search
              className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: C.inkSubtle }}
            />
            <input
              value={facebookPageSearchTerm}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search by Facebook page name (min 2 chars)..."
              className="w-full rounded-lg border py-2 pl-10 pr-4 text-sm outline-none transition-shadow"
              style={{
                background: C.sunken,
                borderColor: C.border,
                color: C.ink,
              }}
            />
          </div>

          {showFacebookPageDropdown && (
            <div
              className="overflow-hidden rounded-lg border"
              style={{ background: C.surface, borderColor: C.border }}
            >
              {filteredFacebookPages.length > 0 ? (
                <div className="max-h-[280px] overflow-y-auto">
                  {filteredFacebookPages.map((page) => (
                    <button
                      key={page.id}
                      className="flex min-h-14 w-full items-center gap-3 border-b p-3 text-left transition-colors last:border-b-0"
                      style={{ borderColor: C.border }}
                      onClick={() => onSelect(page)}
                    >
                      <FacebookPageIcon size="md" />
                      <div className="min-w-0">
                        <span
                          className="block truncate text-sm font-medium"
                          style={{ color: C.ink }}
                        >
                          {page.name}
                        </span>
                        <p className="text-xs" style={{ color: C.inkMuted }}>
                          Facebook Page
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="p-3 text-center text-sm" style={{ color: C.inkMuted }}>
                  No Facebook pages found
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </FlatCard>
  )
}
