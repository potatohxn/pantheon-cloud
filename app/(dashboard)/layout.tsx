import { Suspense } from "react"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { AppSidebar } from "@/components/app-sidebar"
import { DashboardHeader } from "@/components/dashboard-header"
import { DashboardThemeProvider } from "@/components/design/theme-provider"
import { DashboardSurface } from "@/components/dashboard-surface"
import { SessionRevocationGuard } from "@/components/session-revocation-guard"
import { PusherProvider } from "@/lib/pusher-client"
import { getPermissionsForRole } from "@/lib/permissions"
import {
  SIDEBAR_PAGE_KEYS,
  resolveSidebarPageForPath,
  type SidebarPageKey,
} from "@/lib/sidebar-pages"
import {
  getSidebarVisibilityMatrix,
  isSidebarPageVisible,
} from "@/lib/sidebar-visibility"
import { getSession } from "@/lib/session"
import { getSessionActivity } from "@/lib/auth-guard"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // Server-side revocation gate. One indexed, request-cached status read (no
  // 30s client poll). A disabled user — including one returning after closing
  // their tab — never gets the dashboard rendered: we sign them out client-side
  // (which clears the cookie and avoids the /login<->/dashboard proxy bounce).
  const { userId, active } = await getSessionActivity()
  if (!userId) redirect("/login")
  if (!active) {
    return (
      <PusherProvider>
        <SessionRevocationGuard userId={userId} forceRevoke />
        <div className="flex min-h-svh items-center justify-center bg-background px-6 text-center text-sm text-muted-foreground">
          Your account has been disabled. Signing you out…
        </div>
      </PusherProvider>
    )
  }

  return (
    <PusherProvider>
      <DashboardThemeProvider>
        <Suspense fallback={null}>
          <AuthenticatedSessionGuard />
        </Suspense>
        <div className="flex min-h-svh min-w-0">
          <Suspense fallback={<SidebarFallback />}>
            <AuthenticatedSidebar />
          </Suspense>
          <main className="relative flex min-h-svh min-w-0 flex-1 flex-col overflow-x-hidden bg-background md:pl-[3.05rem]">
            <DashboardSurface>
              <Suspense fallback={<HeaderFallback />}>
                <AuthenticatedHeader />
              </Suspense>
              <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-4 text-sm sm:px-5 sm:py-5 lg:p-6">
                <div className="mx-auto w-full min-w-0 max-w-[1600px]">{children}</div>
              </div>
            </DashboardSurface>
          </main>
        </div>
      </DashboardThemeProvider>
    </PusherProvider>
  )
}

async function AuthenticatedSidebar() {
  const session = await getSession()
  if (!session?.user) redirect("/login")
  const role = session.user.role

  const [permissions, matrix, requestHeaders] = await Promise.all([
    getPermissionsForRole(role),
    getSidebarVisibilityMatrix(),
    headers(),
  ])

  const canViewStaff =
    role === "SUPER_ADMIN" ||
    role === "ADMIN" ||
    role === "MANAGER" ||
    permissions["staff.create"] ||
    permissions["staff.password.change"] ||
    permissions["staff.pin.change"] ||
    permissions["staff.activation.toggle"]
  const canToggleStaffActivation = permissions["staff.activation.toggle"]

  // Effective visibility: a page shows only if the matrix allows it, and the
  // staff pages additionally require their existing permission gate.
  const canManageWhitelist =
    role === "SUPER_ADMIN" || permissions["whitelist.manage"]

  const isVisible = (key: SidebarPageKey): boolean => {
    if (!isSidebarPageVisible(matrix, role, key)) return false
    if (key === "staff") return canViewStaff
    if (key === "staff.disable") return canToggleStaffActivation
    if (key === "whitelist") return canManageWhitelist
    return true
  }

  // Enforcement: block direct navigation (typed URL, bookmark) to a page that
  // is hidden for this role. The path is forwarded by the proxy as x-pathname.
  const pathname = requestHeaders.get("x-pathname") ?? ""
  const pageKey = pathname ? resolveSidebarPageForPath(pathname) : null
  if (pageKey && !isVisible(pageKey)) {
    redirect("/dashboard")
  }

  const visibleKeys = SIDEBAR_PAGE_KEYS.filter(isVisible)

  return (
    <AppSidebar
      username={session.user.username}
      role={role}
      visibleKeys={visibleKeys}
    />
  )
}

async function AuthenticatedHeader() {
  const session = await getSession()
  if (!session?.user) redirect("/login")

  return (
    <DashboardHeader
      username={session.user.username}
      role={session.user.role}
    />
  )
}

async function AuthenticatedSessionGuard() {
  const session = await getSession()
  if (!session?.user) redirect("/login")

  return <SessionRevocationGuard userId={session.user.id} />
}

function SidebarFallback() {
  return <div className="fixed left-0 z-40 hidden h-full w-[3.05rem] shrink-0 border-r bg-background md:block" />
}

function HeaderFallback() {
  return <div className="h-11 shrink-0 border-b bg-background" />
}
