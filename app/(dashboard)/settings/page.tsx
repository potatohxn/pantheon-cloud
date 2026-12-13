import { redirect } from "next/navigation"
import { getRolePermissionMatrix } from "@/lib/permissions"
import { getSidebarVisibilityMatrix } from "@/lib/sidebar-visibility"
import { getSession } from "@/lib/session"
import { getMaxPagesConfig } from "../whitelist/actions"
import { SettingsClient } from "./settings-client"

export const metadata = { title: "Settings" }

export default async function SettingsPage() {
  const session = await getSession()
  if (!session?.user) redirect("/login")
  if (session.user.role !== "SUPER_ADMIN") redirect("/dashboard")

  const [rolePermissions, whitelistLimits, sidebarVisibility] =
    await Promise.all([
      getRolePermissionMatrix(),
      getMaxPagesConfig(),
      getSidebarVisibilityMatrix(),
    ])

  return (
    <SettingsClient
      whitelistLimits={whitelistLimits}
      rolePermissions={rolePermissions}
      sidebarVisibility={sidebarVisibility}
    />
  )
}
