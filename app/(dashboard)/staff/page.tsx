import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { getPermissionsForRole } from "@/lib/permissions"
import { getSession } from "@/lib/session"
import { StaffClient, type StaffRow } from "./staff-client"

export const metadata = { title: "Staff" }

export default async function StaffPage() {
  const session = (await getSession())!
  const permissions = await getPermissionsForRole(session.user.role)
  const canViewStaff =
    session.user.role === "SUPER_ADMIN" ||
    session.user.role === "ADMIN" ||
    session.user.role === "MANAGER" ||
    permissions["staff.create"] ||
    permissions["staff.password.change"] ||
    permissions["staff.pin.change"] ||
    permissions["staff.activation.toggle"] ||
    permissions["staff.account.close"]
  if (!canViewStaff) redirect("/dashboard")

  const users = await prisma.user.findMany({
    where: {
      role: { not: "SUPER_ADMIN" },
    },
    orderBy: [{ status: "asc" }, { username: "asc" }],
    select: {
      id: true,
      fullName: true,
      username: true,
      role: true,
      shift: true,
      status: true,
      closedAt: true,
      closedReason: true,
      createdAt: true,
      _count: { select: { sessions: true } },
    },
  })

  const staff: StaffRow[] = users.map((u) => ({
    id: u.id,
    fullName: u.fullName,
    username: u.username,
    role: u.role,
    shift: u.shift,
    status: u.status,
    closedAt: u.closedAt?.toISOString() ?? null,
    closedReason: u.closedReason,
    createdAt: u.createdAt.toISOString(),
    activeSessions: u._count.sessions,
  }))

  return (
    <StaffClient
      key={JSON.stringify(staff)}
      initialStaff={staff}
      currentUserId={session.user.id}
      permissions={{
        canEditStaffDetails:
          session.user.role === "ADMIN" || session.user.role === "SUPER_ADMIN",
        canCreateStaff: permissions["staff.create"],
        canChangeStaffPassword: permissions["staff.password.change"],
        canChangeStaffPin: permissions["staff.pin.change"],
        canToggleStaffActivation: permissions["staff.activation.toggle"],
        canCloseAccounts: permissions["staff.account.close"],
      }}
    />
  )
}
