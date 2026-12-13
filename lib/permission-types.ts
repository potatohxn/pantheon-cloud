// Mirrors the Prisma `UserRole` enum. EXECUTIVE is the frontline role (it was
// called AGENT before): confined to its own transactions and its whitelisted
// Facebook pages. Every other role sees all pages and transactions.
export const ROLES = [
  "SUPER_ADMIN",
  "ADMIN",
  "MANAGER",
  "SUPERVISOR",
  "FINANCE",
  "EXECUTIVE",
] as const

export type RoleName = (typeof ROLES)[number]

export const ROLE_LABELS: Record<RoleName, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  MANAGER: "Manager",
  SUPERVISOR: "Supervisor",
  FINANCE: "Finance",
  EXECUTIVE: "Executive",
}

// Roles that can be given to staff from the Staff page (Super Admin is
// created out-of-band with `pnpm create-admin`).
export const STAFF_ROLES = [
  "ADMIN",
  "MANAGER",
  "SUPERVISOR",
  "FINANCE",
  "EXECUTIVE",
] as const satisfies readonly RoleName[]

export type StaffRoleName = (typeof STAFF_ROLES)[number]

export function roleLabel(role: string): string {
  return ROLE_LABELS[role as RoleName] ?? role
}

// The one role scoped to its own transactions and whitelisted pages.
export function isExecutive(role: string): boolean {
  return role === "EXECUTIVE"
}

export const PERMISSIONS = [
  "deposit.cancel",
  "redeem.adjust_amount",
  "redeem.approve",
  "redeem.pay",
  "redeem.decline",
  "redeem.reverse",
  "redeem.force_unlock",
  "staff.create",
  "staff.password.change",
  "staff.pin.change",
  "staff.activation.toggle",
  "staff.account.close",
  "player.name.edit",
  "game.create",
  "analysis.presets.manage",
  "whitelist.manage",
  "permissions.manage",
] as const

export type PermissionKey = (typeof PERMISSIONS)[number]

export type RolePermissionMatrix = Record<RoleName, PermissionKey[]>

export const DEFAULT_ROLE_PERMISSIONS: RolePermissionMatrix = {
  SUPER_ADMIN: [...PERMISSIONS],
  ADMIN: [
    "deposit.cancel",
    "redeem.adjust_amount",
    "redeem.approve",
    "redeem.pay",
    "redeem.decline",
    "redeem.reverse",
    "redeem.force_unlock",
    "staff.create",
    "staff.password.change",
    "staff.pin.change",
    "staff.activation.toggle",
    "player.name.edit",
    "game.create",
    "analysis.presets.manage",
    "whitelist.manage",
  ],
  MANAGER: [
    "deposit.cancel",
    "redeem.adjust_amount",
    "redeem.approve",
    "redeem.pay",
    "redeem.decline",
    "redeem.reverse",
    "redeem.force_unlock",
    "player.name.edit",
    "game.create",
    "whitelist.manage",
  ],
  // Oversees executives on a shift: handles redeem approvals and day-to-day
  // corrections, but not payouts, reversals, games or staff.
  SUPERVISOR: [
    "deposit.cancel",
    "redeem.adjust_amount",
    "redeem.approve",
    "redeem.decline",
    "redeem.force_unlock",
    "player.name.edit",
  ],
  FINANCE: [
    "redeem.adjust_amount",
    "redeem.pay",
    "redeem.decline",
    "redeem.reverse",
  ],
  EXECUTIVE: ["redeem.adjust_amount"],
}

export const PERMISSION_LABELS: Record<PermissionKey, string> = {
  "deposit.cancel": "Cancel payments",
  "redeem.adjust_amount": "Adjust payout amount",
  "redeem.approve": "Approve payouts",
  "redeem.pay": "Mark payouts paid",
  "redeem.decline": "Decline payouts",
  "redeem.reverse": "Reverse payouts",
  "redeem.force_unlock": "Force unlock payouts",
  "staff.create": "Add staff",
  "staff.password.change": "Change staff password",
  "staff.pin.change": "Change staff PIN",
  "staff.activation.toggle": "Toggle staff activation",
  "staff.account.close": "Close Accounts",
  "player.name.edit": "Edit Player Name",
  "game.create": "Add New Game",
  "analysis.presets.manage": "Create & manage analysis presets",
  "whitelist.manage": "Assign executive page whitelist",
  "permissions.manage": "Manage role permissions",
}

export const ROLE_PERMISSION_SETTING_KEY = "roles.permissions"
