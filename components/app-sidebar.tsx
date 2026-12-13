"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { motion, type Transition } from "framer-motion"
import {
  Activity,
  ArrowDownToLine,
  ArrowUpFromLine,
  BanknoteArrowDown,
  BanknoteArrowUp,
  BriefcaseBusiness,
  CheckCheck,
  ChevronsUpDown,
  CircleCheckBig,
  CircleDashed,
  ClipboardCheck,
  CreditCard,
  CreditCardIcon as PaymentIcon,
  Crown,
  Gamepad2,
  Globe,
  Megaphone,
  Merge,
  MessagesSquare,
  LayoutDashboard,
  LogOut,
  PieChart,
  Settings,
  ShieldCheck,
  ShieldOff,
  UserPlus,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react"

import { signOutAction } from "@/app/actions/auth"
import { DASHBOARD_MOBILE_NAV_TOGGLE } from "@/components/dashboard-chrome"
import { PantheonCloudMark } from "@/components/pantheon-cloud-mark"
import {
  SIDEBAR_CATEGORIES,
  SIDEBAR_PAGE_BY_KEY,
  type SidebarPageKey,
} from "@/lib/sidebar-pages"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { useC } from "@/lib/design/palette"
import { cn } from "@/lib/utils"

type NavItem = {
  name: string
  href: string
  icon: React.ComponentType<{ className?: string }>
}

type NavCategory = {
  label: string
  items: NavItem[]
}

const PAGE_ICONS: Record<SidebarPageKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  transactions: CreditCard,
  "playerbase.add": UserPlus,
  "deposits.new": ArrowDownToLine,
  "redeems.new": ArrowUpFromLine,
  playerbase: Users,
  deposits: BanknoteArrowDown,
  redeems: BanknoteArrowUp,
  "redeems.pending": CircleDashed,
  "redeems.approved": CircleCheckBig,
  "redeems.completed": CheckCheck,
  wallets: PaymentIcon,
  "facebook-pages": Globe,
  marketing: Megaphone,
  "playerbase.merge": Merge,
  games: Gamepad2,
  "audit.analysis": PieChart,
  "audit.shift": Activity,
  staff: Users,
  "staff.disable": ShieldOff,
  whitelist: ShieldCheck,
  settings: Settings,
}

const sidebarVariants = {
  open: {
    width: "15rem",
  },
  closed: {
    width: "3.05rem",
  },
}

const contentVariants = {
  open: { display: "block", opacity: 1 },
  closed: { display: "block", opacity: 1 },
}

const variants = {
  open: {
    x: 0,
    opacity: 1,
    transition: {
      x: { stiffness: 1000, velocity: -100 },
    },
  },
  closed: {
    x: -20,
    opacity: 0,
    transition: {
      x: { stiffness: 100 },
    },
  },
}

const transitionProps: Transition = {
  type: "tween",
  ease: "easeOut",
  duration: 0.2,
  staggerChildren: 0.1,
}

const staggerVariants = {
  open: {
    transition: { staggerChildren: 0.03, delayChildren: 0.02 },
  },
}

const ROLE_ICONS: Record<string, LucideIcon> = {
  SUPER_ADMIN: Crown,
  ADMIN: ShieldCheck,
  MANAGER: BriefcaseBusiness,
  SUPERVISOR: ClipboardCheck,
  FINANCE: Wallet,
  EXECUTIVE: MessagesSquare,
}

export function AppSidebar({
  username,
  role,
  visibleKeys,
}: {
  username: string
  role: string
  visibleKeys: SidebarPageKey[]
}) {
  const pathname = usePathname()
  const [desktopNavExpanded, setDesktopNavExpanded] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const C = useC()
  const RoleIcon = ROLE_ICONS[role] ?? UserRound
  const visibleSet = new Set(visibleKeys)
  const visibleCategories: NavCategory[] = SIDEBAR_CATEGORIES.filter(
    (category) => !category.hiddenFromSidebar,
  )
    .map((category) => ({
      label: category.label,
      items: category.keys
        .filter((key) => visibleSet.has(key))
        .map((key) => {
          const page = SIDEBAR_PAGE_BY_KEY[key]
          return { name: page.label, href: page.href, icon: PAGE_ICONS[key] }
        }),
    }))
    .filter((category) => category.items.length > 0)
  const roleLabel = role
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")

  useEffect(() => {
    const handleMobileToggle = () =>
      setMobileNavOpen((current) => !current)

    window.addEventListener(DASHBOARD_MOBILE_NAV_TOGGLE, handleMobileToggle)

    return () => {
      window.removeEventListener(DASHBOARD_MOBILE_NAV_TOGGLE, handleMobileToggle)
    }
  }, [])

  return (
    <>
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent
          side="left"
          className="w-[min(18rem,calc(100vw-1rem))] border-r p-0 [&>button]:hidden md:hidden"
          style={{ background: C.surface, borderColor: C.border }}
        >
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SidebarPanel
            collapsed={false}
            pathname={pathname}
            username={username}
            roleLabel={roleLabel}
            RoleIcon={RoleIcon}
            visibleCategories={visibleCategories}
            onNavigate={() => setMobileNavOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <motion.div
        className="sidebar fixed left-0 z-40 hidden h-full shrink-0 border-r md:block"
        initial={desktopNavExpanded ? "open" : "closed"}
        animate={desktopNavExpanded ? "open" : "closed"}
        variants={sidebarVariants}
        transition={transitionProps}
        style={{ borderColor: C.border }}
        onMouseEnter={() => setDesktopNavExpanded(true)}
        onMouseLeave={() => setDesktopNavExpanded(false)}
      >
        <SidebarPanel
          collapsed={!desktopNavExpanded}
          pathname={pathname}
          username={username}
          roleLabel={roleLabel}
          RoleIcon={RoleIcon}
          visibleCategories={visibleCategories}
        />
      </motion.div>
    </>
  )
}

function SidebarPanel({
  collapsed,
  pathname,
  username,
  roleLabel,
  RoleIcon,
  visibleCategories,
  onNavigate,
}: {
  collapsed: boolean
  pathname: string
  username: string
  roleLabel: string
  RoleIcon: LucideIcon
  visibleCategories: NavCategory[]
  onNavigate?: () => void
}) {
  const C = useC()

  return (
      <motion.div
        className="relative z-40 flex h-full shrink-0 flex-col transition-all"
        variants={contentVariants}
        style={{ background: C.surface, color: C.inkMuted }}
      >
        <motion.ul variants={staggerVariants} className="flex h-full flex-col">
          <div className="flex grow flex-col items-center">
            <div
              className="flex h-11 w-full shrink-0 items-center border-b px-3"
              style={{ borderColor: C.border }}
            >
              <Link
                href="/dashboard"
                onClick={onNavigate}
                className={cn(
                  "flex h-8 items-center rounded-md",
                  collapsed ? "w-full justify-center px-0" : "gap-2 px-1",
                )}
                style={{ color: C.ink }}
              >
                <span className="inline-flex size-5 shrink-0 items-center justify-center">
                  <PantheonCloudMark className="size-4" />
                </span>
                <motion.li variants={variants}>
                  {!collapsed && (
                    <span className="block whitespace-nowrap text-xs font-semibold">
                      Pantheon Cloud
                    </span>
                  )}
                </motion.li>
              </Link>
            </div>

            <div className="flex h-full w-full flex-col">
              <div className="flex grow flex-col gap-4">
                <div className="h-16 grow overflow-y-auto p-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  <div className="flex w-full flex-col gap-6">
                    {visibleCategories.map((category, categoryIndex) => {
                      return (
                        <div key={category.label} className="flex flex-col gap-1.5">
                          {/* Fixed-height header reserves the same space when
                              collapsed or expanded, so hover-expanding never
                              shifts the items vertically. */}
                          <div className="flex h-4 items-center px-2">
                            {collapsed
                              ? categoryIndex > 0 && (
                                  <Separator
                                    className="w-full"
                                    style={{ background: C.border }}
                                  />
                                )
                              : (
                                <p
                                  className="whitespace-nowrap text-[10px] font-semibold uppercase tracking-wider"
                                  style={{ color: C.inkSubtle }}
                                >
                                  {category.label}
                                </p>
                              )}
                          </div>
                          {category.items.map((item) => {
                            const Icon = item.icon
                            const isActive = pathname === item.href

                            return (
                              <Link
                                key={item.href}
                                href={item.href}
                                onClick={onNavigate}
                                className={cn(
                                  "flex h-8 w-full flex-row items-center rounded-md px-2 py-1.5 transition hover:bg-[var(--nav-hover-bg)] hover:text-[var(--nav-hover-ink)]",
                                )}
                                style={
                                  isActive
                                    ? {
                                        background: C.elevated,
                                        color: C.elevatedInk,
                                        boxShadow: C.activeShadow,
                                      }
                                    : ({
                                        color: C.inkMuted,
                                        "--nav-hover-bg": C.sunken,
                                        "--nav-hover-ink": C.ink,
                                      } as React.CSSProperties)
                                }
                              >
                                <Icon className="h-4 w-4 shrink-0" />
                                <motion.li variants={variants}>
                                  {!collapsed && (
                                    <p className="ml-2 text-xs font-medium">
                                      {item.name}
                                    </p>
                                  )}
                                </motion.li>
                              </Link>
                            )
                          })}
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>

              <div className="flex flex-col p-2">
                <div>
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger className="w-full">
                      <div
                        className="flex h-8 w-full flex-row items-center gap-2 rounded-md px-2 py-1.5 transition hover:bg-[var(--nav-hover-bg)] hover:text-[var(--nav-hover-ink)]"
                        style={
                          {
                            color: C.inkMuted,
                            "--nav-hover-bg": C.sunken,
                            "--nav-hover-ink": C.ink,
                          } as React.CSSProperties
                        }
                      >
                        <span
                          className="inline-flex size-4 shrink-0 items-center justify-center"
                          style={{ color: C.ink }}
                          title={roleLabel}
                          aria-label={roleLabel}
                        >
                          <RoleIcon className="h-4 w-4" />
                        </span>
                        <motion.li
                          variants={variants}
                          className="flex w-full items-center gap-2"
                        >
                          {!collapsed && (
                            <>
                              <p className="truncate text-xs font-medium capitalize">
                                {username}
                              </p>
                              <ChevronsUpDown
                                className="ml-auto h-4 w-4"
                                style={{ color: C.inkSubtle }}
                              />
                            </>
                          )}
                        </motion.li>
                      </div>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      sideOffset={5}
                      className="rounded-lg border"
                      style={{
                        background: C.surface,
                        borderColor: C.border,
                        color: C.ink,
                        boxShadow: C.tooltipShadow,
                      }}
                    >
                      <div className="flex flex-row items-center gap-2 p-2">
                        <span
                          className="inline-flex size-6 shrink-0 items-center justify-center"
                          style={{ color: C.ink }}
                        >
                          <RoleIcon className="h-4 w-4" />
                        </span>
                        <div className="flex flex-col text-left">
                          <span className="text-sm font-medium capitalize">
                            {username}
                          </span>
                          <span
                            className="line-clamp-1 text-xs"
                            style={{ color: C.inkSubtle }}
                          >
                            {roleLabel}
                          </span>
                        </div>
                      </div>
                      <DropdownMenuSeparator style={{ background: C.border }} />
                      <form action={signOutAction}>
                        <DropdownMenuItem asChild>
                          <button
                            type="submit"
                            className="flex w-full items-center gap-2"
                          >
                            <LogOut className="h-4 w-4" />
                            Sign out
                          </button>
                        </DropdownMenuItem>
                      </form>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            </div>
          </div>
        </motion.ul>
      </motion.div>
  )
}
