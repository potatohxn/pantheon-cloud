import { renderTransactionHistoryPage } from "../transactions/transaction-history-page"

export const metadata = { title: "All Deposits" }

export default async function DepositsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  return renderTransactionHistoryPage({
    searchParams,
    basePath: "/deposits",
    scope: "DEPOSIT",
  })
}
