// Channel naming conventions:
//   private-user-{userId}        - user-specific events (e.g. revocation)
//   private-locks                - redeem-lock state broadcasts
//   private-redeems              - redeem queue/status broadcasts
//   private-transactions         - transaction-list status broadcasts
//   private-settings             - settings change broadcasts
export const channels = {
  user: (userId: string) => `private-user-${userId}`,
  locks: "private-locks",
  redeems: "private-redeems",
  transactions: "private-transactions",
  settings: "private-settings",
} as const

export const events = {
  userRevoked: "user:revoked",
  pendingLockChanged: "lock:pending:changed",
  approvedLockChanged: "lock:approved:changed",
  redeemChanged: "redeem:changed",
  transactionChanged: "transaction:changed",
  settingChanged: "setting:changed",
} as const

export type RedeemStatus = "PENDING" | "APPROVED" | "PAID" | "DECLINED"
export type RedeemLockType = "pending" | "approved"

export type RealtimeRedeem = {
  id: string
  amount: number
  status: RedeemStatus
  createdAt: string
  approvedAt: string | null
  paidAt: string | null
  playerName: string
  playerUsername: string | null
  pageId: string | null
  pageName: string | null
  gameName: string | null
  platformName: string | null
  agentName: string | null
}

export type RedeemChangedPayload = {
  transactionId: string
  status: RedeemStatus
  redeem: RealtimeRedeem | null
  at: string
}

export type LockChangedPayload = {
  lockType: RedeemLockType
  transactionId?: string
  lock?: {
    userId: string
    holder: string
    createdAt: string
  } | null
  reaped?: number
  at: string
}

export type UserRevokedPayload = {
  userId: string
  reason: "disabled"
  at: string
}

// Broadcast on the transactions list channel whenever a transaction's status
// changes (e.g. a deposit is created or cancelled). Subscribers flip the
// matching card in place for instant feedback, then refetch to resync filters.
export type TransactionChangedPayload = {
  transactionId: string
  status: string
  at: string
}
