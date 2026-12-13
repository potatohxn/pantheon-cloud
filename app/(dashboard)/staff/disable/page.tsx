import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { roleHasPermission } from "@/lib/permissions"
import { getSession } from "@/lib/session"
import {
  StaffControlClient,
  type StaffControlRow,
} from "./staff-control-client"

export const metadata = { title: "Staff Control" }

export default async function StaffControlPage() {
  const session = await getSession()
  if (!session?.user) redirect("/login")
  if (!(await roleHasPermission(session.user.role, "staff.activation.toggle"))) {
    redirect("/dashboard")
  }

  const users = await prisma.user.findMany({
    where: {
      role: { not: "SUPER_ADMIN" },
      // Closed accounts (staff who left) are managed from /staff, not here.
      closedAt: null,
    },
    orderBy: [{ status: "asc" }, { role: "asc" }, { username: "asc" }],
    select: {
      id: true,
      fullName: true,
      username: true,
      role: true,
      shift: true,
      status: true,
    },
  })

  const staff: StaffControlRow[] = users.map((user) => ({
    id: user.id,
    fullName: user.fullName,
    username: user.username,
    role: user.role,
    shift: user.shift,
    status: user.status,
  }))

  return (
    <StaffControlClient
      key={JSON.stringify(staff)}
      initialStaff={staff}
      currentUserId={session.user.id}
    />
  )
}
