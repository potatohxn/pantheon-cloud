import "server-only"

import { Prisma } from "@prisma/client"
import { isExecutive } from "@/lib/permission-types"

// EXECUTIVE (formerly AGENT) is the only role confined to its own transactions.
// Every other role (super admin / admin / manager / supervisor / finance) sees
// all transactions.
export { isExecutive }

// Bare SQL condition that limits a transaction query to the executive's own
// rows (`t."createdByUserId" = <id>`). Returns `TRUE` for every other role so
// it can be AND-ed into a WHERE clause or pushed into a conditions array
// unconditionally. Assumes the Transaction table is aliased `t` (the convention
// in every raw query in this codebase).
export function agentOwnTxnCondition(user: {
  id: string
  role: string
}): Prisma.Sql {
  return isExecutive(user.role)
    ? Prisma.sql`t."createdByUserId" = ${user.id}`
    : Prisma.sql`TRUE`
}
