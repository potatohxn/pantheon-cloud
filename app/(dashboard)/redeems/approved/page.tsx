import { renderRedeemQueuePage } from "../redeem-queue-page"

export const metadata = { title: "Approved Payouts" }

export default async function ApprovedRedeemsPage() {
  return renderRedeemQueuePage("approved")
}
