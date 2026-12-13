import { prisma } from "@/lib/prisma"
import { roleHasPermission } from "@/lib/permissions"
import { getSession } from "@/lib/session"
import { GamesClient } from "./games-client"

export const metadata = { title: "Available Games" }

export default async function GamesPage() {
  const session = (await getSession())!
  const [games, canCreateGame] = await Promise.all([
    prisma.game.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        createdAt: true,
      },
    }),
    roleHasPermission(session.user.role, "game.create"),
  ])

  return <GamesClient games={games} canCreateGame={canCreateGame} />
}
