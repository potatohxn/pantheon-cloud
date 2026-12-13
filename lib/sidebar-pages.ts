import { ROLES, type RoleName } from "@/lib/permission-types"

// Single source of truth for every sidebar page. The sidebar UI, the
// per-role visibility matrix, and the route-access guard all read from here.
// Order follows the category grouping below (see SIDEBAR_CATEGORIES).
export const SIDEBAR_PAGES = [
  // Main
  { key: "dashboard", label: "Dashboard", href: "/dashboard" },
  { key: "transactions", label: "Record History", href: "/transactions" },
  // Player search moved to the global header command (⌘K). This key no longer
  // renders in the sidebar, but it stays here so it remains the longest-prefix
  // access guard for the /playerbase/[playerId] detail pages.
  { key: "playerbase", label: "Player Profiles", href: "/playerbase" },
  // Logs
  { key: "deposits", label: "View All Payments", href: "/deposits" },
  { key: "redeems", label: "View All Payouts", href: "/redeems" },
  // Redeems
  { key: "redeems.pending", label: "Pending Payouts", href: "/redeems/pending" },
  { key: "redeems.approved", label: "Approved Payouts", href: "/redeems/approved" },
  { key: "redeems.completed", label: "Completed Payouts", href: "/redeems/completed" },
  // Header quick-actions — not rendered in the sidebar (see SIDEBAR_CATEGORIES),
  // but kept here so per-role access is still enforced.
  { key: "playerbase.add", label: "Add New Player", href: "/playerbase/add" },
  { key: "playerbase.merge", label: "Merge Duplicates", href: "/playerbase/merge" },
  { key: "deposits.new", label: "Add New Token", href: "/deposits/new" },
  { key: "redeems.new", label: "Add New Payout", href: "/redeems/new" },
  // Marketing
  { key: "marketing", label: "Marketing", href: "/marketing" },
  // Management
  { key: "facebook-pages", label: "Facebook Pages", href: "/facebook-pages" },
  { key: "games", label: "Available Games", href: "/games" },
  { key: "wallets", label: "Payment Wallets", href: "/wallets" },
  // Analytics
  { key: "audit.analysis", label: "Financial Analysis", href: "/audit/analysis" },
  { key: "audit.shift", label: "Shift Audit", href: "/audit/shift-analysis" },
  // Staff
  { key: "staff", label: "Staff", href: "/staff" },
  { key: "staff.disable", label: "Staff Control", href: "/staff/disable" },
  // System
  { key: "whitelist", label: "Whitelist", href: "/whitelist" },
  { key: "settings", label: "Settings", href: "/settings" },
] as const

export type SidebarPage = (typeof SIDEBAR_PAGES)[number]
export type SidebarPageKey = SidebarPage["key"]

export const SIDEBAR_PAGE_KEYS = SIDEBAR_PAGES.map((page) => page.key) as SidebarPageKey[]

export const SIDEBAR_PAGE_BY_KEY = Object.fromEntries(
  SIDEBAR_PAGES.map((page) => [page.key, page]),
) as Record<SidebarPageKey, SidebarPage>

export type SidebarCategory = {
  id: string
  label: string
  keys: SidebarPageKey[]
  // Categories flagged here are not rendered in the sidebar (e.g. the header
  // quick-actions). They still appear in the Settings visibility matrix so
  // per-role access stays configurable.
  hiddenFromSidebar?: boolean
}

// Category grouping used to render the sidebar (labelled sections, sorted by
// purpose). The Settings → Sidebar
// Visibility matrix renders from this same list.
export const SIDEBAR_CATEGORIES: SidebarCategory[] = [
  { id: "main", label: "Main", keys: ["dashboard", "transactions"] },
  {
    // Player detail pages — reachable via the global search command, not the
    // sidebar. Kept configurable in the Settings visibility matrix.
    id: "player-profiles",
    label: "Player Profiles",
    keys: ["playerbase"],
    hiddenFromSidebar: true,
  },
  {
    id: "redeems",
    label: "Payouts",
    keys: ["redeems.pending", "redeems.approved", "redeems.completed"],
  },
  {
    // Header quick-actions — kept configurable but not shown in the sidebar.
    id: "quick-actions",
    label: "Quick Actions",
    keys: ["playerbase.add", "deposits.new", "redeems.new"],
    hiddenFromSidebar: true,
  },
  { id: "marketing", label: "Marketing", keys: ["marketing"] },
  { id: "management", label: "Management", keys: ["facebook-pages", "games", "wallets", "playerbase.merge"] },
  { id: "logs", label: "Logs", keys: ["deposits", "redeems"] },
  {
    id: "analytics",
    label: "Analytics",
    keys: ["audit.analysis", "audit.shift"],
  },
  { id: "staff", label: "Staff", keys: ["staff", "staff.disable"] },
  { id: "system", label: "System", keys: ["whitelist", "settings"] },
]

// Pages that can never be hidden for any role — Dashboard is the post-login
// landing page and the redirect target for blocked pages, so hiding it would
// trap users in a redirect loop.
export const LOCKED_VISIBLE_PAGES: SidebarPageKey[] = ["dashboard"]

// Pages that keep their own permission gate in addition to visibility. The
// matrix can only hide these — it cannot grant them past the permission check.
export const PERMISSION_GATED_PAGES: SidebarPageKey[] = ["staff", "staff.disable", "playerbase.merge"]

export type SidebarVisibilityMatrix = Record<RoleName, SidebarPageKey[]>

// By default every role can see every page (staff pages remain permission-gated).
export const DEFAULT_SIDEBAR_VISIBILITY = Object.fromEntries(
  ROLES.map((role) => [role, [...SIDEBAR_PAGE_KEYS]]),
) as SidebarVisibilityMatrix

export const SIDEBAR_VISIBILITY_SETTING_KEY = "sidebar.visibility"

// Resolve which sidebar page (if any) governs access to a pathname, using the
// longest matching href on segment boundaries. This means a detail route such
// as `/deposits/123` is governed by the `/deposits` page, while `/deposits/new`
// resolves to its own page.
export function resolveSidebarPageForPath(
  pathname: string,
): SidebarPageKey | null {
  let best: { key: SidebarPageKey; length: number } | null = null
  for (const page of SIDEBAR_PAGES) {
    const matches =
      pathname === page.href || pathname.startsWith(`${page.href}/`)
    if (matches && (!best || page.href.length > best.length)) {
      best = { key: page.key, length: page.href.length }
    }
  }
  return best?.key ?? null
}
