import { prisma } from "@/lib/prisma"
import { isExecutive } from "@/lib/permission-types"

export type AccessibleFacebookPage = {
  id: string
  name: string
}

export async function getAccessibleFacebookPages({
  userId,
  role,
}: {
  userId: string
  role: string
}): Promise<AccessibleFacebookPage[]> {
  if (!isExecutive(role)) {
    return prisma.facebookPage.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    })
  }

  const rows = await prisma.agentFacebookWhitelist.findMany({
    where: {
      agentUserId: userId,
      facebookPage: { isActive: true },
    },
    select: {
      facebookPage: {
        select: { id: true, name: true },
      },
    },
    orderBy: {
      facebookPage: { name: "asc" },
    },
  })

  return rows.map((row) => row.facebookPage)
}
