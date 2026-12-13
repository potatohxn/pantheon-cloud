import { renderTransactionListPage } from "../transaction-list-page"

export const metadata = { title: "Payments" }

export default async function LegacyDepositsPage() {
  return renderTransactionListPage({
    scope: "DEPOSIT",
  })
}
