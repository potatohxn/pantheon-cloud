import { redirect } from "next/navigation"

export default function LegacyRedeemsPage() {
  redirect("/redeems/pending")
}
