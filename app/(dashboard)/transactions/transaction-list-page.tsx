import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { roleHasPermission } from "@/lib/permissions"
import { getSession } from "@/lib/session"
import { isExecutive } from "@/lib/agent-scope"
import { getAccessibleFacebookPages } from "@/lib/facebook-page-access"
import { isPusherConfigured } from "@/lib/env"
import { queryTransactions, type ListScope } from "./transaction-list-query"
import { TransactionsClient } from "./transactions-client"

type ListOptionsPayload = {
  games: { id: string; name: string }[]
  pages: { id: string; name: string }[]
  staff: { id: string; username: string }[]
}

const COPY: Record<ListScope, { title: string; subtitle: string; resultsLabel: string }> = {
  all: {
    title: "Today's Transactions",
    subtitle: "All transactions from today, in real time.",
    resultsLabel: "Transactions",
  },
  DEPOSIT: {
    title: "Today's Deposits",
    subtitle: "All deposits from today, in real time.",
    resultsLabel: "Deposits",
  },
  REDEEM: {
    title: "Today's Redeems",
    subtitle: "All redeems from today, in real time.",
    resultsLabel: "Redeems",
  },
}

export async function renderTransactionListPage({
  scope,
  recentTwoDaysOnly = false,
}: {
  scope: ListScope
  recentTwoDaysOnly?: boolean
}) {
  const session = await getSession()
  const includeType = scope === "all"
  const initialType = includeType ? "all" : scope

  // Agents are hard-scoped to their own transactions (enforced in
  // queryTransactions). The staff filter is pre-selected to themselves and the
  // dropdown is hidden client-side — they cannot view other staff. Other roles
  // default to all and keep the full staff picker.
  const viewerIsAgent = !!session?.user && isExecutive(session.user.role)
  const defaultStaff =
    viewerIsAgent && session?.user
      ? { id: session.user.id, name: session.user.username }
      : null

  const [initial, optionsRows, canCancelDeposits] = await Promise.all([
    queryTransactions({
      scope,
      recentTwoDaysOnly,
      type: initialType,
      status: "all",
      playerId: null,
      gameId: null,
      facebookPageId: null,
      staffId: defaultStaff?.id ?? null,
    }),
    prisma.$queryRaw<ListOptionsPayload[]>(Prisma.sql`
      SELECT
        COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object('id', g."id", 'name', g."name")
            ORDER BY g."name"
          )
          FROM "Game" g
        ), '[]'::jsonb) AS games,
        COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object('id', fp."id", 'name', fp."name")
            ORDER BY fp."name"
          )
          FROM "FacebookPage" fp
        ), '[]'::jsonb) AS pages,
        COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object('id', u."id", 'username', u."username")
            ORDER BY u."username"
          )
          FROM "User" u
        ), '[]'::jsonb) AS staff
    `),
    session?.user
      ? roleHasPermission(session.user.role, "deposit.cancel")
      : Promise.resolve(false),
  ])

  const optionsPayload = optionsRows[0]
  // Agents may only ever see/select their whitelisted pages, and only
  // themselves in the staff filter. Non-agents get the full option lists.
  const agentPages =
    viewerIsAgent && session?.user
      ? await getAccessibleFacebookPages({
          userId: session.user.id,
          role: session.user.role,
        })
      : null
  const filterOptions = {
    games: (optionsPayload?.games ?? []).map((g) => ({ id: g.id, name: g.name })),
    pages: agentPages
      ? agentPages.map((p) => ({ id: p.id, name: p.name }))
      : (optionsPayload?.pages ?? []).map((p) => ({ id: p.id, name: p.name })),
    staff: viewerIsAgent
      ? defaultStaff
        ? [defaultStaff]
        : []
      : (optionsPayload?.staff ?? []).map((s) => ({ id: s.id, name: s.username })),
  }

  const copy = COPY[scope]
  const title = recentTwoDaysOnly ? "Recent Transactions" : copy.title
  const subtitle = recentTwoDaysOnly
    ? "Transactions from today and yesterday."
    : copy.subtitle

  return (
    <TransactionsClient
      scope={scope}
      recentTwoDaysOnly={recentTwoDaysOnly}
      title={title}
      subtitle={subtitle}
      resultsLabel={copy.resultsLabel}
      filterOptions={filterOptions}
      defaultStaff={defaultStaff}
      agentView={viewerIsAgent}
      initialRows={initial.rows}
      initialHasMore={initial.hasMore}
      canCancelDeposits={canCancelDeposits}
      realtimeEnabled={isPusherConfigured}
    />
  )
}
