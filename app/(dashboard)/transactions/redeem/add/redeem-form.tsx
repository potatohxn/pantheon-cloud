"use client"

import { useState, useTransition, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { motion } from "framer-motion"
import { ArrowUpFromLine, CheckCircle, X, AlertTriangle } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { PlayerSearchInput } from "@/components/player-search-input"
import { type PlayerSearchResult } from "@/lib/player-search"
import { FacebookPageSelector } from "@/components/transactions/facebook-page-selector"
import {
  Banner,
  Field,
  FlatCard,
  SilverButton,
} from "@/components/design/surface"
import { FacebookPageIcon } from "@/components/design/facebook-page-icon"
import { NUM, useC } from "@/lib/design/palette"
import { formatAmount } from "@/lib/format-amount"
import {
  TransactionModalFooter,
  TransactionModalFrame,
  TransactionModalHeader,
  TransactionSnapshotField,
  TransactionSnapshotLink,
} from "@/components/transactions/transaction-detail-shell"
import { createRedeem } from "../actions"

type Page = { id: string; name: string }
type Credential = {
  id: string
  gameId: string
  gameName: string
  gamingUsername: string
}

async function fetchCredentialsForPlayer(
  playerId: string,
): Promise<Credential[]> {
  const { getPlayerCredentials } = await import("../../../playerbase/actions")
  return getPlayerCredentials(playerId)
}

export function RedeemForm({ pages }: { pages: Page[] }) {
  const router = useRouter()
  const C = useC()
  const step2Ref = useRef<HTMLDivElement>(null)
  const step3Ref = useRef<HTMLDivElement>(null)

  const [facebookPageId, setFacebookPageId] = useState<string>("")
  const [player, setPlayer] = useState<PlayerSearchResult | null>(null)
  const [credentials, setCredentials] = useState<Credential[]>([])
  const [credentialsLoaded, setCredentialsLoaded] = useState(false)
  const [gameId, setGameId] = useState<string>("")
  const [autoSelected, setAutoSelected] = useState(false)
  const [amount, setAmount] = useState("")
  const [notes, setNotes] = useState("")
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const credentialsRequestRef = useRef(0)

  const resetPlayerSelection = () => {
    credentialsRequestRef.current += 1
    setPlayer(null)
    setCredentials([])
    setCredentialsLoaded(false)
    setGameId("")
    setAutoSelected(false)
  }

  const selectPlayer = (nextPlayer: PlayerSearchResult) => {
    const requestId = credentialsRequestRef.current + 1
    credentialsRequestRef.current = requestId
    setPlayer(nextPlayer)
    setCredentials([])
    setCredentialsLoaded(false)
    setGameId("")
    setAutoSelected(false)
    fetchCredentialsForPlayer(nextPlayer.playerId).then((c) => {
      if (credentialsRequestRef.current !== requestId) return
      setCredentials(c)
      setCredentialsLoaded(true)
      if (c.length === 1) {
        setGameId(c[0].gameId)
        setAutoSelected(true)
      } else if (nextPlayer.matchGameId) {
        setGameId(nextPlayer.matchGameId)
        setAutoSelected(true)
      } else {
        setGameId("")
        setAutoSelected(false)
      }
    })
  }

  const handleFacebookPageChange = (nextFacebookPageId: string) => {
    setFacebookPageId(nextFacebookPageId)
    resetPlayerSelection()
  }

  useEffect(() => {
    if (facebookPageId && step2Ref.current) {
      const t = setTimeout(() => {
        step2Ref.current?.scrollIntoView({ behavior: "smooth", block: "center" })
      }, 400)
      return () => clearTimeout(t)
    }
  }, [facebookPageId])

  useEffect(() => {
    if (player && gameId && step3Ref.current) {
      const t = setTimeout(() => {
        step3Ref.current?.scrollIntoView({ behavior: "smooth", block: "center" })
      }, 400)
      return () => clearTimeout(t)
    }
  }, [player, gameId])

  const amountNum = Number(amount)
  const amountValid = Number.isFinite(amountNum) && amountNum > 0
  const hasCredentials = credentials.length > 0
  const canSubmit =
    !!facebookPageId &&
    !!player &&
    hasCredentials &&
    !!gameId &&
    amountValid &&
    !isPending

  const selectedPage = pages.find((p) => p.id === facebookPageId)
  const selectedGame = credentials.find((c) => c.gameId === gameId)

  const handleConfirm = () => {
    if (!canSubmit || !player) return
    startTransition(async () => {
      const result = await createRedeem({
        playerId: player.playerId,
        facebookPageId,
        gameId,
        amount: amountNum,
        notes: notes.trim() || null,
      })
      if ("error" in result) {
        toast.error(result.error)
        setConfirmOpen(false)
        return
      }
      toast.success(
        `Redeem request created for ${player.playerName} — pending approval.`,
      )
      router.push("/transactions")
      router.refresh()
    })
  }

  const handleCancelRedeem = () => {
    setCancelOpen(false)
    router.push("/redeems")
  }

  const showStep2 = !!facebookPageId
  const showStep3 =
    !!player && credentialsLoaded && hasCredentials && !!gameId

  return (
    <>
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center space-y-6">
        <div className="flex flex-col items-center gap-1 text-center">
          <h1
            className="text-2xl font-semibold tracking-tight"
            style={{ color: C.ink }}
          >
            Add redeem
          </h1>
          <p className="text-sm" style={{ color: C.inkMuted }}>
            Submit a withdrawal request for cashout approval.
          </p>
        </div>

        <div className="w-full space-y-4">
          {/* Step 1 */}
          <FlatCard title="Select Facebook Page" icon={<StepNum n={1} />}>
            <FacebookPageSelector
              pages={pages}
              value={facebookPageId}
              onChange={handleFacebookPageChange}
            />
          </FlatCard>

          {/* Step 2 */}
          {showStep2 && (
            <motion.div
              ref={step2Ref}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
            >
              <FlatCard title="Select Player & Game" icon={<StepNum n={2} />}>
                <div className="space-y-4">
                  {player ? (
                    <SelectedPlayerCard
                      player={player}
                      onClear={resetPlayerSelection}
                    />
                  ) : (
                    <Field label="Player" required>
                      <PlayerSearchInput
                        facebookPageId={facebookPageId}
                        onSelect={selectPlayer}
                        placeholder='Search by name, "@username", or "!gamingUsername"'
                        clearOnSelect={false}
                        resultLayout="inline"
                      />
                    </Field>
                  )}

                  {player &&
                    credentialsLoaded &&
                    hasCredentials &&
                    !autoSelected && (
                      <Field label="Game" required>
                        <Select value={gameId} onValueChange={setGameId}>
                          <SelectTrigger>
                            <SelectValue placeholder="Pick the game this redeem pays from" />
                          </SelectTrigger>
                          <SelectContent>
                            {credentials.map((c) => (
                              <SelectItem key={c.id} value={c.gameId}>
                                {c.gameName} — @{c.gamingUsername}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                    )}

                  {player &&
                    credentialsLoaded &&
                    hasCredentials &&
                    autoSelected &&
                    selectedGame && (
                      <Banner
                        tone="pos"
                        icon={<CheckCircle className="h-4 w-4" />}
                      >
                        Game auto-selected:{" "}
                        <span style={{ color: C.ink, fontWeight: 500 }}>
                          {selectedGame.gameName}
                        </span>{" "}
                        <span style={{ color: C.inkSubtle }}>
                          @{selectedGame.gamingUsername}
                        </span>
                      </Banner>
                    )}

                  {player && credentialsLoaded && !hasCredentials && (
                    <Banner
                      tone="neg"
                      icon={<AlertTriangle className="h-4 w-4" />}
                    >
                      This player has no gaming credentials. A redeem must be
                      linked to a player, game, and Facebook page — add a game
                      account to this player before creating a redeem.
                    </Banner>
                  )}
                </div>
              </FlatCard>
            </motion.div>
          )}

          {/* Step 3 */}
          {showStep3 && (
            <motion.div
              ref={step3Ref}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
            >
              <FlatCard title="Transaction Details" icon={<StepNum n={3} />}>
                <div className="space-y-4">
                  <Field label="Withdrawal amount (USD)" required>
                    <Input
                      id="amount"
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0.00"
                      className={NUM}
                      required
                    />
                  </Field>

                  <Field
                    label="Notes"
                    hint="Optional — e.g. customer requested via WhatsApp"
                  >
                    <Textarea
                      id="notes"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder=""
                      rows={3}
                    />
                  </Field>

                  <Banner tone="warn">
                    This redeem will be submitted as <strong>Pending</strong> for
                    cashout approval. It counts in redeem totals once marked paid.
                  </Banner>

                  <div className="flex gap-3 pt-1">
                    <SilverButton
                      type="button"
                      onClick={() => setCancelOpen(true)}
                      disabled={isPending}
                      className="flex-1 gap-2 px-4 py-2 text-sm"
                    >
                      <X className="h-4 w-4" />
                      Cancel redeem
                    </SilverButton>
                    <SilverButton
                      type="button"
                      onClick={() => setConfirmOpen(true)}
                      disabled={!canSubmit}
                      className="flex-1 gap-2 px-4 py-2 text-sm"
                    >
                      <ArrowUpFromLine className="h-4 w-4" />
                      Review redeem
                    </SilverButton>
                  </div>
                </div>
              </FlatCard>
            </motion.div>
          )}
        </div>
      </div>

      {/* Confirmation Modal */}
      {confirmOpen && player && (
        <TransactionModalFrame
          onClose={() => setConfirmOpen(false)}
          closeDisabled={isPending}
          compact
        >
          <TransactionModalHeader
            title="Confirm Redeem"
            onClose={() => setConfirmOpen(false)}
            closeDisabled={isPending}
          />

          <div className="max-h-[calc(100dvh-8rem)] overflow-y-auto p-4 sm:max-h-[calc(90dvh-126px)] sm:p-5">
            <div className="mx-auto grid w-full max-w-[452px] gap-3 sm:grid-cols-[repeat(2,minmax(0,220px))]">
              <TransactionSnapshotField
                label="Player Name"
                value={
                  <TransactionSnapshotLink href={`/playerbase/${player.playerId}`}>
                    {player.playerName}
                  </TransactionSnapshotLink>
                }
              />
              <TransactionSnapshotField
                label="Player Username"
                value={
                  player.playerUsername ? `@${player.playerUsername}` : "—"
                }
              />
              <TransactionSnapshotField
                label="Amount"
                value={formatAmount(amountNum)}
                valueClassName={NUM}
              />
              <TransactionSnapshotField
                label="Facebook Page Name"
                value={
                  selectedPage ? (
                    <span className="inline-flex min-w-0 items-center gap-2">
                      <FacebookPageIcon size="xs" />
                      <span className="truncate">{selectedPage.name}</span>
                    </span>
                  ) : (
                    "—"
                  )
                }
              />
              <TransactionSnapshotField
                label="Game Name"
                value={selectedGame?.gameName ?? "—"}
              />
              <TransactionSnapshotField
                label="Player Gaming Username"
                value={
                  selectedGame ? `@${selectedGame.gamingUsername}` : "—"
                }
              />
            </div>

            {notes.trim() && (
              <div
                className="mx-auto mt-3 w-full max-w-[452px] rounded-lg border px-4 py-3"
                style={{ background: C.sunken, borderColor: C.border }}
              >
                <p
                  className="text-[11px] font-medium leading-4"
                  style={{ color: C.inkSubtle }}
                >
                  Notes
                </p>
                <p
                  className="mt-1 whitespace-pre-wrap text-sm font-medium leading-5"
                  style={{ color: C.ink }}
                >
                  {notes.trim()}
                </p>
              </div>
            )}
          </div>

          <TransactionModalFooter>
            <SilverButton
              type="button"
              onClick={() => setConfirmOpen(false)}
              disabled={isPending}
              className="px-4 py-2 text-sm"
            >
              Back
            </SilverButton>
            <SilverButton
              type="button"
              onClick={handleConfirm}
              disabled={isPending}
              className="px-4 py-2 text-sm"
            >
              {isPending ? "Processing..." : "Confirm Redeem"}
            </SilverButton>
          </TransactionModalFooter>
        </TransactionModalFrame>
      )}

      {/* Cancel Redeem Modal */}
      {cancelOpen && (
        <div
          className="fixed inset-0 z-50 flex items-stretch justify-center p-2 sm:items-center sm:p-4"
          style={{ background: "rgba(0,0,0,0.45)" }}
          onClick={() => setCancelOpen(false)}
        >
          <div
            className="relative flex max-h-[calc(100dvh-1rem)] w-full max-w-md flex-col rounded-xl border"
            style={{
              background: C.surface,
              borderColor: C.border,
              boxShadow: "0 24px 48px rgba(0,0,0,0.25)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="overflow-y-auto p-4 sm:p-6">
              <div className="mb-4 flex flex-col gap-1">
                <h2
                  className="text-lg font-semibold tracking-tight"
                  style={{ color: C.ink }}
                >
                  Cancel this redeem?
                </h2>
                <p className="text-sm" style={{ color: C.inkMuted }}>
                  Your entries will be discarded and you&apos;ll return to the
                  redeems page.
                </p>
              </div>
              <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                <SilverButton
                  type="button"
                  onClick={() => setCancelOpen(false)}
                  className="flex-1 px-4 py-2 text-sm"
                >
                  Keep editing
                </SilverButton>
                <SilverButton
                  type="button"
                  onClick={handleCancelRedeem}
                  className="flex-1 px-4 py-2 text-sm"
                >
                  Yes, cancel
                </SilverButton>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

// ─── Small helpers (file-local) ────────────────────────────────────────────

function StepNum({ n }: { n: number }) {
  const C = useC()
  return (
    <span
      className={`text-[11px] tabular-nums ${NUM}`}
      style={{ color: C.inkSubtle }}
    >
      {String(n).padStart(2, "0")}
    </span>
  )
}

function SelectedPlayerCard({
  player,
  onClear,
}: {
  player: PlayerSearchResult
  onClear: () => void
}) {
  const C = useC()
  return (
    <div
      className="flex items-center gap-3 rounded-lg border p-3"
      style={{ background: C.sunken, borderColor: C.border }}
    >
      <div
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
        style={{ background: C.ink, color: C.page }}
      >
        {player.playerName.charAt(0).toUpperCase()}
      </div>
      <span
        className="min-w-0 flex-1 truncate text-sm font-semibold"
        style={{ color: C.ink }}
      >
        {player.playerName}
      </span>
      <span className="h-4 w-px shrink-0" style={{ background: C.border }} />
      <span
        className="min-w-0 basis-[30%] truncate text-sm"
        style={{ color: C.inkMuted }}
      >
        {player.playerUsername ? `@${player.playerUsername}` : "@unassigned"}
      </span>
      <span className="h-4 w-px shrink-0" style={{ background: C.border }} />
      <span
        className="inline-flex min-w-0 max-w-[36%] items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium"
        style={{
          background: C.surface,
          borderColor: C.borderStrong,
          color: C.inkMuted,
        }}
      >
        <FacebookPageIcon size="xs" />
        <span className="truncate">
          {player.facebookPageName ?? "Unassigned page"}
        </span>
      </span>
      <button
        type="button"
        onClick={onClear}
        aria-label="Change player"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors"
        style={{ color: C.inkMuted }}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
