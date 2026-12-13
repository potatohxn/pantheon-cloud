import { renderRedeemQueuePage } from "../redeem-queue-page"

export const metadata = { title: "Pending Redeems" }

export default async function PendingRedeemsPage() {
  return renderRedeemQueuePage("pending")
}
