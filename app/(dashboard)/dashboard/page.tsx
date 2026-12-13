import { getSession } from "@/lib/session"
import { roleHasPermission } from "@/lib/permissions"
import { DashboardTiles } from "./dashboard-tiles"

export const metadata = { title: "Dashboard" }

export default async function DashboardPage() {
  const session = await getSession()
  const username = session!.user.username

  const canManageWhitelist =
    session!.user.role === "SUPER_ADMIN" ||
    (await roleHasPermission(session!.user.role, "whitelist.manage"))

  return (
    <DashboardTiles
      username={username}
      canManageWhitelist={canManageWhitelist}
    />
  )
}
