import { renderTransactionListPage } from "./transaction-list-page"

export const metadata = { title: "Record History" }

export default async function TransactionsPage() {
  return renderTransactionListPage({
    scope: "all",
    recentTwoDaysOnly: true,
  })
}
