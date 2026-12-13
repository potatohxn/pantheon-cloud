import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getSession } from "@/lib/session"
import { getOutreachPages } from "@/lib/marketing/outreach"
import { OutreachClient } from "./outreach-client"

export const metadata: Metadata = { title: "Marketing — Outreach" }

export default async function MarketingPage() {
  const session = await getSession()
  if (!session?.user) redirect("/login")

  const pages = await getOutreachPages(session.user.id, session.user.role)

  return <OutreachClient pages={pages} />
}
