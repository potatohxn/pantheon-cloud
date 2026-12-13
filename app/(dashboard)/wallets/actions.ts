"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { requireActiveUser } from "@/lib/auth-guard"
import { adjustPlatformBalance } from "@/lib/ledger-balances"

const platformFields = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  address: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  isActive: z.boolean(),
  parentId: z.string().trim().min(1).nullable(),
})

const accountAddressRule = {
  message: "Address is required for accounts.",
  path: ["address"],
}

const platformSchema = platformFields.refine(
  (d) => d.parentId === null || !!d.address,
  accountAddressRule,
)

// Creating a wallet may name a service that doesn't exist yet (there is no
// separate "add service" screen): it is reused if one with that name exists,
// otherwise created alongside the wallet.
const createPlatformSchema = platformFields
  .extend({
    newServiceName: z.string().trim().min(1).max(100).nullable().optional(),
  })
  .refine((d) => !(d.parentId && d.newServiceName), {
    message: "Pick an existing service or name a new one, not both.",
    path: ["newServiceName"],
  })
  .refine(
    (d) => (d.parentId === null && !d.newServiceName) || !!d.address,
    accountAddressRule,
  )

type PlatformInput = z.input<typeof platformSchema>
type CreatePlatformInput = z.input<typeof createPlatformSchema>
type ActionResult = { success: true } | { error: string }
const WALLET_MOVEMENT_ROLES = new Set([
  "SUPER_ADMIN",
  "ADMIN",
  "MANAGER",
  "FINANCE",
])

const movementAmountSchema = z
  .number()
  .finite("Amount must be a valid number")
  .positive("Amount must be positive")
  .max(99_999_999, "Amount is too large")

const transferSchema = z.object({
  fromPlatformId: z.string().trim().min(1, "Source wallet is required"),
  toPlatformId: z.string().trim().min(1, "Destination wallet is required"),
  amount: movementAmountSchema,
})

const cashoutSchema = z.object({
  platformId: z.string().trim().min(1, "Wallet is required"),
  amount: movementAmountSchema,
  note: z
    .string()
    .trim()
    .max(500, "Note must be 500 characters or fewer")
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null)),
})

const adjustSchema = z.object({
  platformId: z.string().trim().min(1, "Wallet is required"),
  amount: movementAmountSchema,
  direction: z.enum(["add", "remove"]),
  note: z
    .string()
    .trim()
    .max(500, "Note must be 500 characters or fewer")
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null)),
})

async function requireSession() {
  return requireActiveUser()
}

function revalidateWalletViews(...platformIds: string[]) {
  revalidatePath("/wallets")
  for (const platformId of platformIds) {
    revalidatePath(`/wallets/${platformId}`)
  }
}

export async function createPaymentPlatform(raw: CreatePlatformInput) {
  const session = await requireSession()
  const { newServiceName, ...data } = createPlatformSchema.parse(raw)

  if (data.parentId) {
    const parent = await prisma.paymentPlatform.findUnique({
      where: { id: data.parentId },
      select: { parentId: true },
    })
    if (!parent) return { error: "Selected service no longer exists." }
    if (parent.parentId) return { error: "Cannot nest an account under another account." }
  }

  try {
    await prisma.$transaction(async (tx) => {
      let parentId = data.parentId
      if (newServiceName) {
        const existing = await tx.paymentPlatform.findFirst({
          where: {
            parentId: null,
            name: { equals: newServiceName, mode: "insensitive" },
          },
          select: { id: true },
        })
        parentId =
          existing?.id ??
          (
            await tx.paymentPlatform.create({
              data: {
                name: newServiceName,
                address: null,
                isActive: true,
                parentId: null,
                createdByUserId: session.user.id,
                balance: { create: {} },
              },
              select: { id: true },
            })
          ).id
      }

      await tx.paymentPlatform.create({
        data: {
          ...data,
          parentId,
          createdByUserId: session.user.id,
          balance: { create: {} },
        },
      })
    })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: "A payment platform with that name already exists." }
    }
    throw err
  }

  revalidateWalletViews()
  return { success: true }
}

export async function updatePaymentPlatform(id: string, raw: PlatformInput) {
  const session = await requireSession()
  const data = platformSchema.parse(raw)

  if (data.parentId === id) return { error: "A platform cannot be its own parent." }

  if (data.parentId) {
    const parent = await prisma.paymentPlatform.findUnique({
      where: { id: data.parentId },
      select: { parentId: true },
    })
    if (!parent) return { error: "Selected service no longer exists." }
    if (parent.parentId) return { error: "Cannot nest an account under another account." }
  } else {
    const childCount = await prisma.paymentPlatform.count({ where: { parentId: id } })
    if (childCount > 0) {
      return {
        error: `Cannot convert to account — ${childCount} account${childCount === 1 ? "" : "s"} belong to this service.`,
      }
    }
  }

  const existing = await prisma.paymentPlatform.findUnique({
    where: { id },
    select: { isActive: true },
  })
  if (!existing) return { error: "Wallet no longer exists." }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.paymentPlatform.update({ where: { id }, data })

      if (existing.isActive !== data.isActive) {
        await tx.platformActivity.create({
          data: {
            platformId: id,
            description: data.isActive ? "Wallet activated" : "Wallet deactivated",
            actorUserId: session.user.id,
          },
        })
      }
    })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: "A payment platform with that name already exists." }
    }
    throw err
  }

  revalidateWalletViews(id)
  return { success: true }
}

export async function deletePaymentPlatform(id: string) {
  await requireSession()

  const txCount = await prisma.transaction.count({ where: { paymentPlatformId: id } })
  if (txCount > 0) {
    return {
      error: `Cannot delete — ${txCount} transaction${txCount === 1 ? "" : "s"} reference this platform. Deactivate it instead.`,
    }
  }

  const childCount = await prisma.paymentPlatform.count({ where: { parentId: id } })
  if (childCount > 0) {
    return {
      error: `Cannot delete — ${childCount} account${childCount === 1 ? "" : "s"} belong to this service. Delete or reassign them first.`,
    }
  }

  await prisma.paymentPlatform.delete({ where: { id } })
  revalidateWalletViews()
  return { success: true }
}

export async function createPlatformTransfer(raw: {
  fromPlatformId: string
  toPlatformId: string
  amount: number
}): Promise<ActionResult> {
  const session = await requireSession()
  if (!WALLET_MOVEMENT_ROLES.has(session.user.role)) {
    return { error: "You do not have permission to transfer wallet funds." }
  }
  const data = transferSchema.parse(raw)

  if (data.fromPlatformId === data.toPlatformId) {
    return { error: "Choose two different wallets for a transfer." }
  }

  const platforms = await prisma.paymentPlatform.findMany({
    where: {
      id: { in: [data.fromPlatformId, data.toPlatformId] },
    },
    select: {
      id: true,
      parentId: true,
    },
  })
  const platformById = new Map(platforms.map((platform) => [platform.id, platform]))
  const fromPlatform = platformById.get(data.fromPlatformId)
  const toPlatform = platformById.get(data.toPlatformId)

  if (!fromPlatform || !toPlatform) {
    return { error: "One of the selected wallets no longer exists." }
  }
  if (!fromPlatform.parentId || !toPlatform.parentId) {
    return { error: "Transfers can only be made between wallets." }
  }

  await prisma.$transaction(async (tx) => {
    await tx.platformTransfer.create({
      data: {
        fromPlatformId: data.fromPlatformId,
        toPlatformId: data.toPlatformId,
        amount: data.amount,
        completedAt: new Date(),
      },
    })
    await adjustPlatformBalance(tx, data.fromPlatformId, -data.amount)
    await adjustPlatformBalance(tx, data.toPlatformId, data.amount)
  })

  revalidateWalletViews(data.fromPlatformId, data.toPlatformId)
  return { success: true }
}

export async function cashoutPaymentPlatform(raw: {
  platformId: string
  amount: number
  note: string | null
}): Promise<ActionResult> {
  const session = await requireSession()
  if (!WALLET_MOVEMENT_ROLES.has(session.user.role)) {
    return { error: "You do not have permission to record wallet cashouts." }
  }
  const data = cashoutSchema.parse(raw)

  const platform = await prisma.paymentPlatform.findUnique({
    where: { id: data.platformId },
    select: { parentId: true },
  })
  if (!platform) return { error: "Wallet no longer exists." }
  if (!platform.parentId) return { error: "Cashout can only be recorded on wallets." }

  await prisma.$transaction(async (tx) => {
    await tx.platformActivity.create({
      data: {
        platformId: data.platformId,
        description: data.note ? `Cashout: ${data.note}` : "Cashout",
        amount: -data.amount,
        actorUserId: session.user.id,
      },
    })
    await adjustPlatformBalance(tx, data.platformId, -data.amount)
  })

  revalidateWalletViews(data.platformId)
  return { success: true }
}

// Manual balance correction. Like cashout, it writes a wallet-only
// PlatformActivity ledger row (never a Transaction, so audit pages don't see
// it) and moves the cached balance. Signed by direction: add = +, remove = -.
export async function adjustWalletBalance(raw: {
  platformId: string
  amount: number
  direction: "add" | "remove"
  note: string | null
}): Promise<ActionResult> {
  const session = await requireSession()
  if (!WALLET_MOVEMENT_ROLES.has(session.user.role)) {
    return { error: "You do not have permission to adjust wallet balances." }
  }
  const data = adjustSchema.parse(raw)

  const platform = await prisma.paymentPlatform.findUnique({
    where: { id: data.platformId },
    select: { parentId: true },
  })
  if (!platform) return { error: "Wallet no longer exists." }
  if (!platform.parentId) return { error: "Balance can only be adjusted on wallets." }

  const signed = data.direction === "add" ? data.amount : -data.amount
  const label = data.direction === "add" ? "Manual add" : "Manual remove"

  await prisma.$transaction(async (tx) => {
    await tx.platformActivity.create({
      data: {
        platformId: data.platformId,
        description: data.note ? `${label}: ${data.note}` : label,
        amount: signed,
        actorUserId: session.user.id,
      },
    })
    await adjustPlatformBalance(tx, data.platformId, signed)
  })

  revalidateWalletViews(data.platformId)
  return { success: true }
}
