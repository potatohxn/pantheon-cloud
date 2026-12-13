import { getSession } from "@/lib/session"
import { MergeClient } from "./merge-client"

export const metadata = { title: "Merge Duplicates" }

export default async function MergeDuplicatesPage() {
  const session = (await getSession())!
  const role = session.user.role
  if (role !== "ADMIN" && role !== "SUPER_ADMIN") {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Only admins can merge duplicate player profiles.
      </div>
    )
  }
  return <MergeClient />
}
