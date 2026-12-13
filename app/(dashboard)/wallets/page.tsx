import { prisma } from "@/lib/prisma"
import { PaymentPlatformsClient } from "./payment-platforms-client"

export const metadata = { title: "Payment Wallets" }

export default async function PaymentPlatformsPage() {
  const platforms = await prisma.paymentPlatform.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      address: true,
      isActive: true,
      createdAt: true,
      parentId: true,
      createdBy: { select: { username: true } },
    },
  })

  // Services are still needed as the parent option for accounts, even though
  // the section was removed from the UI. New services are created from the
  // Add Wallet form.
  const services = platforms
    .filter((p) => p.parentId === null)
    .map((s) => ({ id: s.id, name: s.name }))
  const accounts = platforms
    .filter((p) => p.parentId !== null)
    .map((p) => ({
      id: p.id,
      name: p.name,
      address: p.address,
      isActive: p.isActive,
      createdAt: p.createdAt,
      parentId: p.parentId,
      createdByName: p.createdBy?.username ?? null,
    }))

  return <PaymentPlatformsClient services={services} accounts={accounts} />
}
