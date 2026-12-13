"use server"

import { fetchTransactionDetail } from "@/lib/transaction-detail"
import { isExecutive } from "@/lib/agent-scope"
import { getSession } from "@/lib/session"
import {
  queryTransactions,
  type TxFilterInput,
} from "./transaction-list-query"

export async function getTransactionDetail(transactionId: string) {
  const session = await getSession()
  if (!session?.user) throw new Error("Unauthorized")
  const detail = await fetchTransactionDetail(transactionId)
  // Agents can only open transactions they created — block id-guessing.
  if (
    detail &&
    isExecutive(session.user.role) &&
    detail.createdByUserId !== session.user.id
  ) {
    throw new Error("Unauthorized")
  }
  return detail
}

// Filtered transaction list, driven entirely by client state (no URL params).
export async function fetchTransactions(input: TxFilterInput) {
  const session = await getSession()
  if (!session?.user) throw new Error("Unauthorized")
  return queryTransactions(input)
}
