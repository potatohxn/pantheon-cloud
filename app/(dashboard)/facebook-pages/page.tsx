import { prisma } from "@/lib/prisma"
import { FacebookPagesClient } from "./facebook-pages-client"

export const metadata = { title: "Facebook Pages" }

export default async function FacebookPagesPage() {
  const pages = await prisma.facebookPage.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      createdAt: true,
    },
  })

  return <FacebookPagesClient pages={pages} />
}
