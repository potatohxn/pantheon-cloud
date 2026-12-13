import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { getAnalysisData } from "@/lib/analytics"
import { getSession } from "@/lib/session"
import { roleHasPermission } from "@/lib/permissions"
import { getAnalysisPresets } from "./actions"
import { AnalysisClient } from "./analysis-client"

type FilterOptionsPayload = {
  pages: { id: string; name: string }[]
  platforms: { id: string; name: string }[]
  games: { id: string; name: string }[]
}

export const metadata = { title: "Financial Analysis" }

// Clean URL: no query params. Initial view is "today" with no filters; the
// client refetches via the getAnalysisData server action as the user changes
// the range or filters.
export default async function AnalysisPage() {
  const [optionRows, data, presets, session] = await Promise.all([
    prisma.$queryRaw<FilterOptionsPayload[]>(Prisma.sql`
      SELECT
        COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object('id', fp."id", 'name', fp."name")
            ORDER BY fp."name"
          )
          FROM "FacebookPage" fp
          WHERE fp."isActive" = true
        ), '[]'::jsonb) AS pages,
        COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object('id', svc."id", 'name', svc."name")
            ORDER BY svc."name"
          )
          FROM "PaymentPlatform" svc
          WHERE svc."isActive" = true AND svc."parentId" IS NULL
        ), '[]'::jsonb) AS platforms,
        COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object('id', g."id", 'name', g."name")
            ORDER BY g."name"
          )
          FROM "Game" g
          WHERE g."isActive" = true
        ), '[]'::jsonb) AS games
    `),
    getAnalysisData({ preset: "today" }),
    getAnalysisPresets(),
    getSession(),
  ])
  const options = optionRows[0] ?? { pages: [], platforms: [], games: [] }
  const role = session?.user?.role
  const canManagePresets = role
    ? await roleHasPermission(role, "analysis.presets.manage")
    : false

  return (
    <AnalysisClient
      pages={options.pages}
      platforms={options.platforms}
      games={options.games}
      initialData={data}
      presets={presets}
      canManagePresets={canManagePresets}
    />
  )
}
