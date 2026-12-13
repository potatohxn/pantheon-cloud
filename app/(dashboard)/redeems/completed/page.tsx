import { renderRedeemQueuePage } from "../redeem-queue-page"

export const metadata = { title: "Completed Redeems" }

export default async function CompletedRedeemsPage() {
  return renderRedeemQueuePage("completed")
}
