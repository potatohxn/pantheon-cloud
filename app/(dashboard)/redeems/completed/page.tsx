import { renderRedeemQueuePage } from "../redeem-queue-page"

export const metadata = { title: "Completed Payouts" }

export default async function CompletedRedeemsPage() {
  return renderRedeemQueuePage("completed")
}
