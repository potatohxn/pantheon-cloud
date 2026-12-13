import { renderTransactionListPage } from "./transaction-list-page"

export const metadata = { title: "Transactions" }

export default async function TransactionsPage() {
  return renderTransactionListPage({
    scope: "all",
    recentTwoDaysOnly: true,
  })
}
