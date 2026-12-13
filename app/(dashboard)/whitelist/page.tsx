import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { roleHasPermission } from "@/lib/permissions"
import { getSession } from "@/lib/session"
import { AgentWhitelist } from "./agent-whitelist"
import { getMaxPagesConfig } from "./actions"
import { DEFAULT_MAX_PAGES, type WhitelistRole } from "./constants"

export const metadata = { title: "Whitelist" }

type WhitelistPageProps = {
  searchParams: Promise<{ agent?: string }>
}

// Managers (and anyone granted `whitelist.manage`) assign Facebook pages to
// agents here. Agents no longer self-serve — they only ever see the pages
// assigned to them. Access is gated by the permission; Super Admin always in.
export default async function WhitelistPage({ searchParams }: WhitelistPageProps) {
  const session = await getSession()
  if (!session?.user) redirect("/login")

  const canManage =
    session.user.role === "SUPER_ADMIN" ||
    (await roleHasPermission(session.user.role, "whitelist.manage"))
  if (!canManage) redirect("/dashboard")

  const { agent: agentParam } = await searchParams

  const [limits, agentRows, allPages] = await Promise.all([
    getMaxPagesConfig(),
    prisma.user.findMany({
      where: { role: "EXECUTIVE", status: "ACTIVE" },
      orderBy: { username: "asc" },
      select: {
        id: true,
        username: true,
        role: true,
        shift: true,
        _count: { select: { facebookWhitelist: true } },
      },
    }),
    prisma.facebookPage.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ])

  const agents = agentRows
    .map((a) => ({
      id: a.id,
      username: a.username,
      role: a.role,
      shift: a.shift,
      pageCount: a._count.facebookWhitelist,
      maxPages:
        limits[a.role as WhitelistRole] ??
        DEFAULT_MAX_PAGES[a.role as WhitelistRole],
    }))
    // Agents with the fewest whitelisted pages float to the top so the ones
    // still needing pages assigned are the easiest to reach.
    .sort((a, b) => a.pageCount - b.pageCount)

  const selectedAgent = agentParam
    ? agents.find((a) => a.id === agentParam) ?? null
    : null

  const whitelist = selectedAgent
    ? (
        await prisma.agentFacebookWhitelist.findMany({
          where: { agentUserId: selectedAgent.id },
          select: {
            facebookPageId: true,
            facebookPage: { select: { name: true } },
          },
          orderBy: { facebookPage: { name: "asc" } },
        })
      ).map((entry) => ({
        facebookPageId: entry.facebookPageId,
        pageName: entry.facebookPage.name,
      }))
    : []

  return (
    <div className="mx-auto max-w-6xl">
      <AgentWhitelist
        agents={agents}
        allPages={allPages}
        selectedAgent={selectedAgent}
        whitelist={whitelist}
      />
    </div>
  )
}
