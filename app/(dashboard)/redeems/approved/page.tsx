import { renderRedeemQueuePage } from "../redeem-queue-page"

export const metadata = { title: "Approved Redeems" }

export default async function ApprovedRedeemsPage() {
  return renderRedeemQueuePage("approved")
}
