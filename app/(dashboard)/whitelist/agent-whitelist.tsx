"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  CheckCircle,
  Circle,
  Clock,
  Search,
  Settings,
  Sparkles,
  UserRound,
  Users,
} from "lucide-react"
import { toast } from "sonner"
import { FacebookPageIcon } from "@/components/design/facebook-page-icon"
import { FlatCard } from "@/components/design/surface"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useC } from "@/lib/design/palette"
import {
  STAFF_SHIFT_OPTIONS,
  staffShiftLabel,
  type StaffShiftSelection,
} from "@/lib/staff-shifts"
import {
  addPageToAgentWhitelist,
  removePageFromAgentWhitelist,
} from "./actions"

type Agent = {
  id: string
  username: string
  role: string
  shift: string | null
  pageCount: number
  maxPages: number
}

type Page = {
  id: string
  name: string
}

type WhitelistEntry = {
  facebookPageId: string
  pageName: string
}

export function AgentWhitelist({
  agents,
  allPages,
  selectedAgent,
  whitelist,
}: {
  agents: Agent[]
  allPages: Page[]
  selectedAgent: Agent | null
  whitelist: WhitelistEntry[]
}) {
  const C = useC()
  const router = useRouter()
  const searchParams = useSearchParams()
  const [agentQuery, setAgentQuery] = useState("")
  const [pageQuery, setPageQuery] = useState("")
  const [shift, setShift] = useState<StaffShiftSelection>("all")

  const handleSelectAgent = (id: string) => {
    const params = new URLSearchParams(searchParams)
    params.set("agent", id)
    router.push(`/whitelist?${params.toString()}`)
  }

  const normalizedAgent = agentQuery.trim().toLowerCase()
  const filteredAgents = agents.filter((agent) => {
    if (normalizedAgent && !agent.username.toLowerCase().includes(normalizedAgent))
      return false
    if (shift !== "all" && agent.shift !== shift) return false
    return true
  })

  return (
    <div className="space-y-5">
      <div className="space-y-1 text-center">
        <h1
          className="text-2xl font-semibold tracking-tight"
          style={{ color: C.ink }}
        >
          Executive Page Whitelist
        </h1>
        <p className="text-sm" style={{ color: C.inkMuted }}>
          Assign the Facebook pages each executive is allowed to work on.
        </p>
      </div>

      {/* Combined toolbar: page search · agent search · shift filter. */}
      <FlatCard title="Search & Filter">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: C.inkSubtle }}
            />
            <Input
              value={pageQuery}
              onChange={(event) => setPageQuery(event.target.value)}
              placeholder="Search Facebook pages…"
              className="pl-9"
            />
          </div>
          <div className="relative flex-1">
            <UserRound
              className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: C.inkSubtle }}
            />
            <Input
              value={agentQuery}
              onChange={(event) => setAgentQuery(event.target.value)}
              placeholder="Search executives…"
              className="pl-9"
            />
          </div>
          <ShiftFilter shift={shift} onChange={setShift} />
        </div>
      </FlatCard>

      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <AgentSidebar
          agents={filteredAgents}
          noAgentsExist={agents.length === 0}
          selectedId={selectedAgent?.id ?? null}
          onSelect={handleSelectAgent}
        />
        {selectedAgent ? (
          <AgentPagePanel
            key={selectedAgent.id}
            agent={selectedAgent}
            pages={allPages}
            query={pageQuery}
            initialSelectedIds={whitelist.map((entry) => entry.facebookPageId)}
          />
        ) : (
          <NoAgentSelected hasAgents={agents.length > 0} />
        )}
      </div>
    </div>
  )
}

// Icon button + dropdown to filter the agent list by shift.
function ShiftFilter({
  shift,
  onChange,
}: {
  shift: StaffShiftSelection
  onChange: (shift: StaffShiftSelection) => void
}) {
  const C = useC()
  const active = shift !== "all"

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border px-3 text-sm transition-colors"
          style={{
            background: active ? C.elevated : C.sunken,
            borderColor: active ? C.borderStrong : C.border,
            color: active ? C.elevatedInk : C.inkMuted,
            boxShadow: active ? C.activeShadow : undefined,
          }}
          title="Filter executives by shift"
          aria-label="Filter executives by shift"
        >
          <Clock className="h-4 w-4" />
          <span>{active ? staffShiftLabel(shift) : "Shift"}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={shift}
          onValueChange={(value) => onChange(value as StaffShiftSelection)}
        >
          {STAFF_SHIFT_OPTIONS.map((option) => (
            <DropdownMenuRadioItem key={option.id} value={option.id}>
              {option.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// ---------------------------------------------------------------------------
// Left rail: pick which agent to manage. Fewest-pages-first ordering and any
// search / shift filtering are applied by the parent before this renders.
// ---------------------------------------------------------------------------

function AgentSidebar({
  agents,
  noAgentsExist,
  selectedId,
  onSelect,
}: {
  agents: Agent[]
  noAgentsExist: boolean
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const C = useC()

  return (
    <FlatCard title="Executives" icon={<Users className="h-4 w-4" />}>
      {noAgentsExist ? (
        <p className="text-sm" style={{ color: C.inkMuted }}>
          No executives yet. Create one in Staff.
        </p>
      ) : agents.length === 0 ? (
        <p className="px-1 py-4 text-center text-xs" style={{ color: C.inkSubtle }}>
          No executives match your search.
        </p>
      ) : (
        <div className="max-h-[65vh] space-y-1 overflow-y-auto pr-0.5">
          {agents.map((agent) => {
            const active = agent.id === selectedId
            const full = agent.pageCount >= agent.maxPages
            return (
              <button
                key={agent.id}
                type="button"
                onClick={() => onSelect(agent.id)}
                className="flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0"
                style={{
                  background: active ? C.elevated : C.surface,
                  color: active ? C.elevatedInk : C.ink,
                  borderColor: active ? C.borderStrong : C.border,
                  boxShadow: active ? C.activeShadow : C.cardShadow,
                }}
              >
                <span className="min-w-0 truncate text-sm">{agent.username}</span>
                <span
                  className="shrink-0 rounded-full border px-2 py-0.5 text-[11px] tabular-nums"
                  style={{
                    borderColor: active ? C.borderStrong : C.border,
                    color: full ? C.neg : active ? C.elevatedInk : C.inkMuted,
                  }}
                >
                  {agent.pageCount}/{agent.maxPages}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </FlatCard>
  )
}

function NoAgentSelected({ hasAgents }: { hasAgents: boolean }) {
  const C = useC()
  return (
    <FlatCard title="Facebook Pages">
      <div
        className="rounded-lg border border-dashed px-4 py-16 text-center"
        style={{ borderColor: C.border }}
      >
        <Users className="mx-auto mb-3 h-8 w-8" style={{ color: C.inkSubtle }} />
        <p className="text-sm font-medium" style={{ color: C.inkMuted }}>
          {hasAgents ? "Select an executive" : "No executives to manage"}
        </p>
        <p className="mt-1 text-xs" style={{ color: C.inkSubtle }}>
          {hasAgents
            ? "Pick an executive from the list to assign their Facebook pages."
            : "Create an executive in Staff to start assigning pages."}
        </p>
      </div>
    </FlatCard>
  )
}

// ---------------------------------------------------------------------------
// Right panel: the agent's page grid — same tile design as before, now driven
// by the manager-selected agent. The page search lives in the shared toolbar
// and is passed down as `query`.
// ---------------------------------------------------------------------------

function AgentPagePanel({
  agent,
  pages,
  query,
  initialSelectedIds,
}: {
  agent: Agent
  pages: Page[]
  query: string
  initialSelectedIds: string[]
}) {
  const router = useRouter()
  const maxPages = agent.maxPages
  const [selectedIds, setSelectedIds] = useState(initialSelectedIds)
  const [animatingIds, setAnimatingIds] = useState<string[]>([])
  const [isPending, startTransition] = useTransition()

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])
  const normalizedQuery = query.trim().toLowerCase()
  const selectedPages = pages.filter((page) => selectedSet.has(page.id))
  const availablePages = pages.filter((page) => !selectedSet.has(page.id))
  const matches = (page: Page) =>
    normalizedQuery.length < 2 ||
    page.name.toLowerCase().includes(normalizedQuery)
  const visibleSelectedPages = selectedPages.filter(matches)
  const visibleAvailablePages = availablePages.filter(matches)

  const animate = (pageId: string) => {
    setAnimatingIds((current) => [...current, pageId])
    window.setTimeout(() => {
      setAnimatingIds((current) => current.filter((id) => id !== pageId))
    }, 300)
  }

  const handleToggle = (page: Page, selected: boolean) => {
    if (isPending) return
    if (!selected && selectedIds.length >= maxPages) {
      toast.error(
        `${agent.username} can only have up to ${maxPages} Facebook pages.`,
      )
      return
    }

    animate(page.id)
    startTransition(async () => {
      const result = selected
        ? await removePageFromAgentWhitelist(agent.id, page.id)
        : await addPageToAgentWhitelist({
            agentUserId: agent.id,
            facebookPageId: page.id,
          })

      if ("error" in result) {
        toast.error(result.error)
        return
      }

      setSelectedIds((current) =>
        selected
          ? current.filter((id) => id !== page.id)
          : [...current, page.id],
      )
      toast.success(
        selected ? "Page removed from whitelist" : "Page added to whitelist",
      )
      router.refresh()
    })
  }

  return (
    <div className="space-y-5">
      <PageSection
        title={`Selected Pages (${selectedPages.length}/${maxPages})`}
        subtitle={`These pages appear in ${agent.username}'s payment and payout forms`}
        icon={<CheckCircle className="h-4 w-4" />}
        pages={visibleSelectedPages}
        emptyTitle={
          normalizedQuery.length >= 2
            ? `No selected pages found matching "${query}"`
            : "No pages selected yet"
        }
        emptyBody={
          normalizedQuery.length >= 2
            ? "Try a different search term."
            : `Choose up to ${maxPages} pages from the available options below.`
        }
        pageState="selected"
        animatingIds={animatingIds}
        disabled={isPending}
        onToggle={(page) => handleToggle(page, true)}
      />

      <PageSection
        title={`Available Pages (${availablePages.length})`}
        subtitle={`Click a page to add it to ${agent.username}'s whitelist`}
        icon={<Settings className="h-4 w-4" />}
        pages={visibleAvailablePages}
        emptyTitle={
          normalizedQuery.length >= 2
            ? `No pages found matching "${query}"`
            : selectedPages.length >= maxPages
              ? "All available pages selected"
              : "No available pages"
        }
        emptyBody={
          normalizedQuery.length >= 2
            ? "Try a different search term."
            : selectedPages.length >= maxPages
              ? `This executive has reached the maximum number of pages (${maxPages}).`
              : "Every active page is already assigned."
        }
        pageState="available"
        animatingIds={animatingIds}
        disabled={isPending || selectedPages.length >= maxPages}
        onToggle={(page) => handleToggle(page, false)}
      />
    </div>
  )
}

function PageSection({
  title,
  subtitle,
  icon,
  pages,
  emptyTitle,
  emptyBody,
  pageState,
  animatingIds,
  disabled,
  onToggle,
}: {
  title: string
  subtitle: string
  icon: React.ReactNode
  pages: Page[]
  emptyTitle: string
  emptyBody: string
  pageState: "selected" | "available"
  animatingIds: string[]
  disabled: boolean
  onToggle: (page: Page) => void
}) {
  const C = useC()

  return (
    <FlatCard title={title} icon={icon}>
      <div className="mb-4 text-sm" style={{ color: C.inkMuted }}>
        {subtitle}
      </div>
      {pages.length === 0 ? (
        <div
          className="rounded-lg border border-dashed px-4 py-8 text-center"
          style={{ borderColor: C.border }}
        >
          <Circle className="mx-auto mb-3 h-8 w-8" style={{ color: C.inkSubtle }} />
          <p className="text-sm font-medium" style={{ color: C.inkMuted }}>
            {emptyTitle}
          </p>
          <p className="mt-1 text-xs" style={{ color: C.inkSubtle }}>
            {emptyBody}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 2xl:grid-cols-7">
          {pages.map((page) => {
            const animating = animatingIds.includes(page.id)
            const selected = pageState === "selected"
            return (
              <button
                key={page.id}
                type="button"
                disabled={disabled}
                onClick={() => onToggle(page)}
                className="relative flex aspect-square flex-col items-center justify-center rounded-xl border p-3 text-center transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
                style={{
                  background: C.surface,
                  borderColor: C.borderStrong,
                  boxShadow: C.cardShadow,
                }}
              >
                {animating ? (
                  <Sparkles
                    className="absolute right-2.5 top-2.5 h-3.5 w-3.5 animate-spin"
                    style={{ color: C.inkMuted }}
                  />
                ) : (
                  <span
                    className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full"
                    style={{ background: selected ? C.pos : C.inkSubtle }}
                    title={selected ? "Selected" : "Available"}
                  />
                )}
                <FacebookPageIcon size="md" />
                <p
                  className="mt-3 line-clamp-2 text-xs font-semibold"
                  style={{ color: C.ink }}
                  title={page.name}
                >
                  {page.name}
                </p>
                <p className="mt-1 text-[10px]" style={{ color: C.inkSubtle }}>
                  {selected ? "Selected" : "Available"}
                </p>
              </button>
            )
          })}
        </div>
      )}
    </FlatCard>
  )
}
