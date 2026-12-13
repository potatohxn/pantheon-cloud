import { ROLES, type RoleName } from "@/lib/permission-types"

export const WHITELIST_ROLES = ROLES

export type WhitelistRole = RoleName

export const DEFAULT_MAX_PAGES: Record<WhitelistRole, number> = {
  SUPER_ADMIN: 25,
  ADMIN: 25,
  MANAGER: 15,
  SUPERVISOR: 15,
  FINANCE: 25,
  EXECUTIVE: 5,
}

export const SETTING_KEY_MAX_PAGES = "whitelist.maxPages"
