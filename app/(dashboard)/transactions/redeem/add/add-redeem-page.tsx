import { redirect } from "next/navigation"
import { getAccessibleFacebookPages } from "@/lib/facebook-page-access"
import { getSession } from "@/lib/session"
import { RedeemForm } from "./redeem-form"

export async function AddRedeemPageContent() {
  const session = await getSession()
  if (!session?.user) redirect("/login")

  const pages = await getAccessibleFacebookPages({
    userId: session.user.id,
    role: session.user.role,
  })

  return <RedeemForm pages={pages} />
}
