import { renderTransactionListPage } from "../transaction-list-page"

export const metadata = { title: "Deposits" }

export default async function LegacyDepositsPage() {
  return renderTransactionListPage({
    scope: "DEPOSIT",
  })
}
