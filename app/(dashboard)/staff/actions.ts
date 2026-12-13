"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { Prisma } from "@prisma/client"
import { hash } from "@node-rs/argon2"
import { getActiveSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"
import { roleHasPermission } from "@/lib/permissions"
import { ROLES, STAFF_ROLES } from "@/lib/permission-types"
import { channels, events } from "@/lib/pusher-events"
import { publishRealtimeEvent } from "@/lib/pusher-server"
import {
  ALL_STAFF_SHIFT_VALUES,
  STAFF_SHIFT_VALUES,
  canUseAllShifts,
  type StaffShift,
  type StaffShiftSelection,
} from "@/lib/staff-shifts"

type ActionResult<T = unknown> = ({ success: true } & T) | { error: string }

// Persisted UserStatus values.
type DbStatus = "ACTIVE" | "INACTIVE"
// Choices offered in the edit modal. "CLOSED" is a UI label only — it maps to
// status INACTIVE plus the closedAt/closedReason markers, so closing reuses all
// the existing inactive (login-block + force-logout) logic.
const EDIT_STATUSES = ["ACTIVE", "INACTIVE", "CLOSED"] as const

const createSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(60)
    .regex(/^[a-z]+$/, "Username can only contain English letters."),
  password: z.string().min(6).max(200),
  pincode: z.string().regex(/^\d{4}$/, "PIN must be exactly 4 digits"),
  // Super Admin is never assignable from the Staff page (see `pnpm create-admin`).
  role: z.enum(STAFF_ROLES),
  shift: z.enum(ALL_STAFF_SHIFT_VALUES),
}).superRefine((data, ctx) => {
  if (data.shift === "all" && !canUseAllShifts(data.role)) {
    ctx.addIssue({
      code: "custom",
      path: ["shift"],
      message: "Only admins can use All Shifts.",
    })
  }
})

const updateSchema = z.object({
  role: z.enum(STAFF_ROLES),
  shift: z.enum(ALL_STAFF_SHIFT_VALUES),
  status: z.enum(EDIT_STATUSES),
  closeReason: z.string().trim().min(3).max(500).optional(),
}).superRefine((data, ctx) => {
  if (data.shift === "all" && !canUseAllShifts(data.role)) {
    ctx.addIssue({
      code: "custom",
      path: ["shift"],
      message: "Only admins can use All Shifts.",
    })
  }
  if (data.status === "CLOSED" && !data.closeReason) {
    ctx.addIssue({
      code: "custom",
      path: ["closeReason"],
      message: "A reason is required to close an account.",
    })
  }
})

const resetPasswordSchema = z.object({
  password: z.string().min(6).max(200),
  pincode: z.string().regex(/^\d{4}$/).optional(),
})

const bulkDeactivateShiftSchema = z.enum(STAFF_SHIFT_VALUES)

async function requireAdmin(): Promise<
  | {
      ok: true
      userId: string
      username: string
      role: (typeof ROLES)[number]
    }
  | { ok: false; error: string }
> {
  const { session, active } = await getActiveSession()
  if (!session?.user) return { ok: false, error: "Unauthorized" }
  if (!active) return { ok: false, error: "Your account has been disabled." }
  if (session.user.role !== "ADMIN" && session.user.role !== "SUPER_ADMIN") {
    return { ok: false, error: "Only admin can manage staff." }
  }
  return {
    ok: true,
    userId: session.user.id,
    username: session.user.username,
    role: session.user.role as (typeof ROLES)[number],
  }
}

async function requireStaffActor(): Promise<
  | {
      ok: true
      userId: string
      username: string
      role: (typeof ROLES)[number]
    }
  | { ok: false; error: string }
> {
  const { session, active } = await getActiveSession()
  if (!session?.user) return { ok: false, error: "Unauthorized" }
  if (!active) return { ok: false, error: "Your account has been disabled." }
  return {
    ok: true,
    userId: session.user.id,
    username: session.user.username,
    role: session.user.role as (typeof ROLES)[number],
  }
}

async function requireStaffPermission(
  role: (typeof ROLES)[number],
  permission:
    | "staff.create"
    | "staff.password.change"
    | "staff.pin.change"
    | "staff.activation.toggle"
    | "staff.account.close",
) {
  return roleHasPermission(role, permission)
}

function revalidateStaffViews() {
  revalidatePath("/staff")
  revalidatePath("/staff/disable")
}

async function publishUserRevocation(userId: string) {
  await publishRealtimeEvent(channels.user(userId), events.userRevoked, {
    userId,
    reason: "disabled",
    at: new Date().toISOString(),
  }).catch(() => {
    // The heartbeat path is the durable fallback when realtime is unavailable.
  })
}

function statusAuditData({
  actorUserId,
  actorUsername,
  targetUserId,
  targetUsername,
  status,
  reason,
}: {
  actorUserId: string
  actorUsername: string
  targetUserId: string
  targetUsername: string
  status: (typeof EDIT_STATUSES)[number]
  reason?: string
}): Prisma.AdminNotificationUncheckedCreateInput {
  const verb =
    status === "ACTIVE" ? "enabled" : status === "CLOSED" ? "closed" : "disabled"
  const title =
    status === "ACTIVE"
      ? "User Enabled"
      : status === "CLOSED"
        ? "Account Closed"
        : "User Disabled"

  return {
    type: "USER_STATUS_CHANGE",
    actorUserId,
    payload: {
      targetUserId,
      targetUsername,
      status,
      ...(reason ? { reason } : {}),
      title,
      message: `User ${targetUsername} ${verb} by ${actorUsername}${
        reason ? ` — ${reason}` : ""
      }`,
    },
  }
}

// Super Admin accounts are managed outside the Staff page (they are not listed
// there). Without this check anyone with a staff permission could reset a
// Super Admin's password or deactivate them by calling these actions directly.
const SUPER_ADMIN_TARGET_ERROR = "Super Admin accounts can't be changed from Staff."

async function isSuperAdminAccount(userId: string): Promise<boolean> {
  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  })
  return target?.role === "SUPER_ADMIN"
}

export async function createUser(raw: {
  fullName: string
  username: string
  password: string
  pincode: string
  role: (typeof ROLES)[number]
  shift: StaffShiftSelection
}): Promise<ActionResult<{ userId: string }>> {
  const guard = await requireStaffActor()
  if (!guard.ok) return { error: guard.error }
  if (!(await requireStaffPermission(guard.role, "staff.create"))) {
    return { error: "You do not have permission to add staff." }
  }
  const parsed = createSchema.safeParse(raw)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid staff details." }
  }
  const data = parsed.data
  try {
    const user = await prisma.user.create({
      data: {
        fullName: data.fullName,
        username: data.username,
        passwordHash: await hash(data.password),
        pincodeHash: await hash(data.pincode),
        role: data.role,
        shift: data.shift,
      },
    })
    revalidateStaffViews()
    return { success: true, userId: user.id }
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: "Username already exists." }
    }
    throw err
  }
}

export async function updateUser(
  id: string,
  raw: {
    role: (typeof ROLES)[number]
    shift: StaffShiftSelection
    status: (typeof EDIT_STATUSES)[number]
    closeReason?: string
  },
): Promise<ActionResult> {
  const guard = await requireAdmin()
  if (!guard.ok) return { error: guard.error }
  const parsed = updateSchema.safeParse(raw)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid staff details." }
  }
  const data = parsed.data
  const current = await prisma.user.findUnique({
    where: { id },
    select: { id: true, username: true, role: true, status: true, closedAt: true },
  })
  if (!current) return { error: "User not found." }
  // The role field can't hold SUPER_ADMIN, so saving would also demote them.
  if (current.role === "SUPER_ADMIN") return { error: SUPER_ADMIN_TARGET_ERROR }

  // "Closed" is just INACTIVE + the closed markers, so closing reuses every bit
  // of the existing inactive (login-block + force-logout) path.
  const wantClosed = data.status === "CLOSED"
  const wasClosed = current.closedAt !== null
  const dbStatus: DbStatus =
    data.status === "CLOSED" ? "INACTIVE" : data.status

  const closeTransition = wantClosed !== wasClosed
  const activationChanged = !closeTransition && current.status !== dbStatus

  if (guard.userId === id && dbStatus !== "ACTIVE") {
    return { error: "Cannot deactivate or close your own account." }
  }
  // Closing/reopening is gated by "Close Accounts"; plain ACTIVE<->INACTIVE by the
  // activation toggle.
  if (closeTransition) {
    if (!(await requireStaffPermission(guard.role, "staff.account.close"))) {
      return { error: "You do not have permission to close or reopen accounts." }
    }
  } else if (activationChanged) {
    if (!(await requireStaffPermission(guard.role, "staff.activation.toggle"))) {
      return { error: "You do not have permission to toggle staff activation." }
    }
  }

  // Stamp closedAt only when first closing; clear both markers on reopen.
  const isClosing = wantClosed && !wasClosed
  const closeFields = wantClosed
    ? {
        closedReason: data.closeReason ?? null,
        ...(isClosing ? { closedAt: new Date() } : {}),
      }
    : { closedAt: null, closedReason: null }
  // Revoke live sessions whenever the account moves out of ACTIVE (force-logout) —
  // same logic for a plain deactivate and for a close.
  const revokeSessions = dbStatus === "INACTIVE" && current.status === "ACTIVE"
  const auditChange = closeTransition || activationChanged

  if (auditChange) {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: { role: data.role, shift: data.shift, status: dbStatus, ...closeFields },
      })
      if (revokeSessions) {
        await tx.session.deleteMany({ where: { userId: id } })
      }
      await tx.adminNotification.create({
        data: statusAuditData({
          actorUserId: guard.userId,
          actorUsername: guard.username,
          targetUserId: current.id,
          targetUsername: current.username,
          status: wantClosed ? "CLOSED" : dbStatus,
          reason: wantClosed ? data.closeReason : undefined,
        }),
      })
    })
    if (revokeSessions) {
      await publishUserRevocation(id)
    }
  } else {
    await prisma.user.update({
      where: { id },
      data: { role: data.role, shift: data.shift, status: dbStatus, ...closeFields },
    })
  }
  revalidateStaffViews()
  return { success: true }
}

export async function resetUserPassword(
  id: string,
  raw: { password: string; pincode?: string },
): Promise<ActionResult> {
  const guard = await requireStaffActor()
  if (!guard.ok) return { error: guard.error }
  if (!(await requireStaffPermission(guard.role, "staff.password.change"))) {
    return { error: "You do not have permission to change staff passwords." }
  }
  if (
    raw.pincode &&
    !(await requireStaffPermission(guard.role, "staff.pin.change"))
  ) {
    return { error: "You do not have permission to change staff PINs." }
  }
  if (guard.role !== "SUPER_ADMIN" && (await isSuperAdminAccount(id))) {
    return { error: SUPER_ADMIN_TARGET_ERROR }
  }
  const data = resetPasswordSchema.parse(raw)
  await prisma.user.update({
    where: { id },
    data: {
      passwordHash: await hash(data.password),
      ...(data.pincode ? { pincodeHash: await hash(data.pincode) } : {}),
    },
  })
  // Optional: also wipe sessions to force re-login.
  await prisma.session.deleteMany({ where: { userId: id } })
  revalidateStaffViews()
  return { success: true }
}

export async function deactivateUser(id: string): Promise<ActionResult> {
  const guard = await requireStaffActor()
  if (!guard.ok) return { error: guard.error }
  if (!(await requireStaffPermission(guard.role, "staff.activation.toggle"))) {
    return { error: "You do not have permission to toggle staff activation." }
  }
  // Can't deactivate yourself.
  if (guard.userId === id) return { error: "Cannot deactivate yourself." }
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, username: true, role: true, status: true, closedAt: true },
  })
  if (!user) return { error: "User not found." }
  if (user.role === "SUPER_ADMIN" && guard.role !== "SUPER_ADMIN") {
    return { error: SUPER_ADMIN_TARGET_ERROR }
  }
  if (user.closedAt) {
    return { error: "This account is closed. Reopen it from Edit first." }
  }
  if (user.status === "INACTIVE") return { success: true }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { status: "INACTIVE" } })
    await tx.session.deleteMany({ where: { userId: id } })
    await tx.adminNotification.create({
      data: statusAuditData({
        actorUserId: guard.userId,
        actorUsername: guard.username,
        targetUserId: user.id,
        targetUsername: user.username,
        status: "INACTIVE",
      }),
    })
  })
  await publishUserRevocation(id)
  revalidateStaffViews()
  return { success: true }
}

export async function deactivateUsersByShift(
  rawShift: StaffShift,
): Promise<ActionResult<{ deactivatedUserIds: string[] }>> {
  const guard = await requireStaffActor()
  if (!guard.ok) return { error: guard.error }
  if (!(await requireStaffPermission(guard.role, "staff.activation.toggle"))) {
    return { error: "You do not have permission to toggle staff activation." }
  }

  const parsed = bulkDeactivateShiftSchema.safeParse(rawShift)
  if (!parsed.success) {
    return { error: "Select a valid shift." }
  }

  const users = await prisma.user.findMany({
    where: {
      id: { not: guard.userId },
      role: { not: "SUPER_ADMIN" },
      shift: parsed.data,
      status: "ACTIVE",
    },
    select: {
      id: true,
      username: true,
    },
  })

  if (users.length === 0) {
    return { success: true, deactivatedUserIds: [] }
  }

  const userIds = users.map((user) => user.id)

  await prisma.$transaction(async (tx) => {
    await tx.user.updateMany({
      where: {
        id: { in: userIds },
        status: "ACTIVE",
      },
      data: { status: "INACTIVE" },
    })
    await tx.session.deleteMany({
      where: { userId: { in: userIds } },
    })
    await tx.adminNotification.createMany({
      data: users.map((user) =>
        statusAuditData({
          actorUserId: guard.userId,
          actorUsername: guard.username,
          targetUserId: user.id,
          targetUsername: user.username,
          status: "INACTIVE",
        }),
      ),
    })
  })

  await Promise.all(users.map((user) => publishUserRevocation(user.id)))
  revalidateStaffViews()
  return { success: true, deactivatedUserIds: userIds }
}

export async function activateUsersByShift(
  rawShift: StaffShift,
): Promise<ActionResult<{ activatedUserIds: string[] }>> {
  const guard = await requireStaffActor()
  if (!guard.ok) return { error: guard.error }
  if (!(await requireStaffPermission(guard.role, "staff.activation.toggle"))) {
    return { error: "You do not have permission to toggle staff activation." }
  }

  const parsed = bulkDeactivateShiftSchema.safeParse(rawShift)
  if (!parsed.success) {
    return { error: "Select a valid shift." }
  }

  const users = await prisma.user.findMany({
    where: {
      id: { not: guard.userId },
      role: { not: "SUPER_ADMIN" },
      shift: parsed.data,
      status: "INACTIVE",
      // Don't bulk-reactivate accounts that were closed (staff who left).
      closedAt: null,
    },
    select: {
      id: true,
      username: true,
    },
  })

  if (users.length === 0) {
    return { success: true, activatedUserIds: [] }
  }

  const userIds = users.map((user) => user.id)

  await prisma.$transaction(async (tx) => {
    await tx.user.updateMany({
      where: {
        id: { in: userIds },
        status: "INACTIVE",
        closedAt: null,
      },
      data: { status: "ACTIVE" },
    })
    await tx.adminNotification.createMany({
      data: users.map((user) =>
        statusAuditData({
          actorUserId: guard.userId,
          actorUsername: guard.username,
          targetUserId: user.id,
          targetUsername: user.username,
          status: "ACTIVE",
        }),
      ),
    })
  })

  revalidateStaffViews()
  return { success: true, activatedUserIds: userIds }
}

export async function activateUser(id: string): Promise<ActionResult> {
  const guard = await requireStaffActor()
  if (!guard.ok) return { error: guard.error }
  if (!(await requireStaffPermission(guard.role, "staff.activation.toggle"))) {
    return { error: "You do not have permission to toggle staff activation." }
  }
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, username: true, status: true, closedAt: true },
  })
  if (!user) return { error: "User not found." }
  if (user.closedAt) {
    return { error: "This account is closed. Reopen it from Edit instead." }
  }
  if (user.status === "ACTIVE") return { success: true }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { status: "ACTIVE" } })
    await tx.adminNotification.create({
      data: statusAuditData({
        actorUserId: guard.userId,
        actorUsername: guard.username,
        targetUserId: user.id,
        targetUsername: user.username,
        status: "ACTIVE",
      }),
    })
  })
  revalidateStaffViews()
  return { success: true }
}
