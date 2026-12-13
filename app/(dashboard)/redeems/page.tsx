import { renderTransactionHistoryPage } from "../transactions/transaction-history-page"

export const metadata = { title: "All Payouts" }

export default async function RedeemsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  return renderTransactionHistoryPage({
    searchParams,
    basePath: "/redeems",
    scope: "REDEEM",
  })
}
