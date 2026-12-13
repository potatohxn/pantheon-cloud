import { redirect } from "next/navigation"
import { getAccessibleFacebookPages } from "@/lib/facebook-page-access"
import { getSession } from "@/lib/session"
import { AddPlayerPageClient } from "./add-player-page-client"

export const metadata = { title: "Add New Player" }

export default async function AddPlayerPage() {
  const session = await getSession()
  if (!session?.user) redirect("/login")

  const pages = await getAccessibleFacebookPages({
    userId: session.user.id,
    role: session.user.role,
  })

  return <AddPlayerPageClient pages={pages} role={session.user.role} />
}
