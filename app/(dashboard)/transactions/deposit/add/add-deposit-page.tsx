import { redirect } from "next/navigation"
import { getAccessibleFacebookPages } from "@/lib/facebook-page-access"
import { getSession } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import { DepositForm } from "./deposit-form"

export async function AddDepositPageContent() {
  const session = await getSession()
  if (!session?.user) redirect("/login")

  const [pages, services, wallets, games] = await Promise.all([
    getAccessibleFacebookPages({
      userId: session.user.id,
      role: session.user.role,
    }),
    prisma.paymentPlatform.findMany({
      where: { isActive: true, parentId: null },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.paymentPlatform.findMany({
      where: { isActive: true, parentId: { not: null } },
      select: {
        id: true,
        name: true,
        address: true,
        parentId: true,
        parent: { select: { name: true, isActive: true } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.game.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ])

  const walletOptions = wallets
    .filter((w) => w.parent?.isActive)
    .map((w) => ({
      id: w.id,
      name: w.name,
      address: w.address,
      serviceId: w.parentId as string,
      serviceName: w.parent?.name ?? null,
    }))

  return (
    <DepositForm
      pages={pages}
      services={services}
      wallets={walletOptions}
      games={games}
    />
  )
}
