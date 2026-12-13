"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  BriefcaseBusiness,
  ClipboardCheck,
  ListChecks,
  MessagesSquare,
  Power,
  PowerOff,
  Search,
  ShieldCheck,
  UserRound,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"
import { useC } from "@/lib/design/palette"
import { ROLE_LABELS, STAFF_ROLES, type RoleName } from "@/lib/permission-types"
import {
  activateUsersByShift,
  activateUser,
  deactivateUser,
  deactivateUsersByShift,
} from "../actions"
import { SilverButton } from "@/components/design/surface"
import {
  TransactionModalFooter,
  TransactionModalFrame,
  TransactionModalHeader,
  TransactionSnapshotField,
} from "@/components/transactions/transaction-detail-shell"
import {
  STAFF_SHIFT_OPTIONS,
  staffShiftLabel,
  type StaffShift,
} from "@/lib/staff-shifts"

type Role = RoleName
type StatusFilter = "all" | "ACTIVE" | "INACTIVE"
type RoleFilter = "all" | Role
type ShiftFilter = "all" | "morning" | "evening" | "night"

export type StaffControlRow = {
  id: string
  fullName: string | null
  username: string
  role: Role
  shift: string | null
  status: "ACTIVE" | "INACTIVE"
}

const STATUS_FILTERS: { id: StatusFilter; name: string }[] = [
  { id: "all", name: "All" },
  { id: "ACTIVE", name: "Active" },
  { id: "INACTIVE", name: "Inactive" },
]

const ROLE_FILTERS: { id: RoleFilter; name: string }[] = [
  { id: "all", name: "All Roles" },
  ...STAFF_ROLES.map((role) => ({ id: role, name: ROLE_LABELS[role] })),
]

const ROLE_ICONS: Record<Role, LucideIcon> = {
  SUPER_ADMIN: ShieldCheck,
  ADMIN: ShieldCheck,
  MANAGER: BriefcaseBusiness,
  SUPERVISOR: ClipboardCheck,
  FINANCE: Wallet,
  EXECUTIVE: MessagesSquare,
}

const STAFF_GRID =
  "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6"

export function StaffControlClient({
  initialStaff,
  currentUserId,
}: {
  initialStaff: StaffControlRow[]
  currentUserId: string
}) {
  const C = useC()
  const router = useRouter()
  const [staff, setStaff] = useState(initialStaff)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all")
  const [shiftFilter, setShiftFilter] = useState<ShiftFilter>("all")
  const [query, setQuery] = useState("")
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null)
  const [isBulkPending, startBulkTransition] = useTransition()

  const shiftFilters = useMemo(() => {
    return [
      { id: "all" as ShiftFilter, name: "All" },
      ...STAFF_SHIFT_OPTIONS.filter((option) => option.id !== "all").map((option) => ({
        id: option.id as ShiftFilter,
        name: option.name,
      })),
    ]
  }, [])

  const filteredStaff = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    return staff.filter((member) => {
      const matchesStatus =
        statusFilter === "all" || member.status === statusFilter
      const matchesRole = roleFilter === "all" || member.role === roleFilter
      const matchesShift =
        shiftFilter === "all" ||
        member.shift?.toLowerCase() === shiftFilter.toLowerCase()
      const matchesQuery =
        normalizedQuery.length === 0 ||
        (member.fullName ?? "").toLowerCase().includes(normalizedQuery) ||
        member.username.toLowerCase().includes(normalizedQuery) ||
        (member.shift ?? "").toLowerCase().includes(normalizedQuery)
      return matchesStatus && matchesRole && matchesShift && matchesQuery
    })
  }, [query, roleFilter, shiftFilter, staff, statusFilter])

  const activeCount = staff.filter((member) => member.status === "ACTIVE").length
  const inactiveCount = staff.length - activeCount
  const bulkShift = shiftFilter === "all" ? null : shiftFilter
  const bulkActiveCount = bulkShift
    ? staff.filter(
        (member) =>
          member.shift === bulkShift &&
          member.status === "ACTIVE" &&
          member.id !== currentUserId,
      ).length
    : 0
  const bulkInactiveCount = bulkShift
    ? staff.filter(
        (member) =>
          member.shift === bulkShift &&
          member.status === "INACTIVE" &&
          member.id !== currentUserId,
      ).length
    : 0
  const bulkAction = bulkActiveCount > 0 ? "deactivate" : "activate"
  const bulkActionCount =
    bulkAction === "deactivate" ? bulkActiveCount : bulkInactiveCount
  const selectedMember =
    staff.find((member) => member.id === selectedMemberId) ?? null

  const handleBulkToggle = () => {
    if (!bulkShift || bulkActionCount === 0) return
    const shiftName = staffShiftLabel(bulkShift)
    const verb = bulkAction === "deactivate" ? "Deactivate" : "Activate"
    if (
      !confirm(
        `${verb} ${bulkActionCount} ${shiftName} account${
          bulkActionCount === 1 ? "" : "s"
        }?`,
      )
    ) {
      return
    }

    startBulkTransition(async () => {
      let changedUserIds: string[]
      if (bulkAction === "deactivate") {
        const result = await deactivateUsersByShift(bulkShift as StaffShift)
        if ("error" in result) {
          toast.error(result.error)
          return
        }
        changedUserIds = result.deactivatedUserIds
      } else {
        const result = await activateUsersByShift(bulkShift as StaffShift)
        if ("error" in result) {
          toast.error(result.error)
          return
        }
        changedUserIds = result.activatedUserIds
      }

      setStaff((current) =>
        current.map((member) =>
          changedUserIds.includes(member.id)
            ? {
                ...member,
                status: bulkAction === "deactivate" ? "INACTIVE" : "ACTIVE",
              }
            : member,
        ),
      )
      toast.success(
        changedUserIds.length === 0
          ? `No ${shiftName} accounts to ${bulkAction}`
          : `${changedUserIds.length} ${shiftName} account${
              changedUserIds.length === 1 ? "" : "s"
            } ${bulkAction}d`,
      )
      router.refresh()
    })
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <div className="flex flex-col items-center gap-1 text-center">
        <h1
          className="text-2xl font-semibold tracking-tight"
          style={{ color: C.ink }}
        >
          Staff Control
        </h1>
        <p className="text-sm" style={{ color: C.inkMuted }}>
          {activeCount} active / {inactiveCount} inactive
        </p>
      </div>

      <div
        className="space-y-3 rounded-xl border p-3"
        style={{ background: C.surface, borderColor: C.border }}
      >
        <div className="flex flex-wrap items-center gap-3">
          <ChipStrip
            items={STATUS_FILTERS}
            activeId={statusFilter}
            onChange={setStatusFilter}
          />
          <SearchBox
            value={query}
            onChange={setQuery}
            placeholder="Search name, username, or shift..."
          />
        </div>
        <ChipStrip
          items={ROLE_FILTERS}
          activeId={roleFilter}
          onChange={setRoleFilter}
          wrap
        />
        <ChipStrip
          items={shiftFilters}
          activeId={shiftFilter}
          onChange={setShiftFilter}
          wrap
        />
      </div>

      <div
        className="rounded-xl border p-4"
        style={{ background: C.surface, borderColor: C.border }}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ListChecks className="h-4 w-4" style={{ color: C.inkMuted }} />
            <h2 className="text-sm font-semibold" style={{ color: C.ink }}>
              Force Logout
            </h2>
            <CountBadge count={filteredStaff.length} />
          </div>
          {bulkShift && (
            <SilverButton
              type="button"
              onClick={handleBulkToggle}
              disabled={isBulkPending || bulkActionCount === 0}
              className="px-4 py-2 text-sm"
            >
              {bulkAction === "deactivate" ? (
                <PowerOff className="h-4 w-4" />
              ) : (
                <Power className="h-4 w-4" />
              )}
              {isBulkPending
                ? bulkAction === "deactivate"
                  ? "Deactivating..."
                  : "Activating..."
                : `${
                    bulkAction === "deactivate" ? "Deactivate" : "Activate"
                  } ${staffShiftLabel(bulkShift)} Shift`}
            </SilverButton>
          )}
        </div>

        {filteredStaff.length === 0 ? (
          <div
            className="rounded-lg border border-dashed py-16 text-center text-sm"
            style={{ borderColor: C.border, color: C.inkSubtle }}
          >
            No staff match the current filters.
          </div>
        ) : (
          <div className={`grid gap-3 ${STAFF_GRID}`}>
            {filteredStaff.map((member) => (
              <ControlCard
                key={member.id}
                member={member}
                onOpen={() => setSelectedMemberId(member.id)}
              />
            ))}
          </div>
        )}
      </div>

      {selectedMember && (
        <StaffControlModal
          key={selectedMember.id}
          member={selectedMember}
          currentUserId={currentUserId}
          onClose={() => setSelectedMemberId(null)}
          onStatusChange={(status) =>
            setStaff((current) =>
              current.map((item) =>
                item.id === selectedMember.id ? { ...item, status } : item,
              ),
            )
          }
        />
      )}
    </div>
  )
}

function ChipStrip<T extends string>({
  items,
  activeId,
  onChange,
  wrap = false,
}: {
  items: { id: T; name: string }[]
  activeId: T
  onChange: (value: T) => void
  wrap?: boolean
}) {
  const C = useC()
  return (
    <div
      className={
        wrap
          ? "flex flex-wrap gap-1 rounded-lg border p-0.5"
          : "inline-flex flex-nowrap rounded-lg border p-0.5"
      }
      style={{ borderColor: C.border, background: C.sunken }}
    >
      {items.map((item) => {
        const active = item.id === activeId
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            className="rounded-md px-3 py-1.5 text-xs font-medium transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0"
            style={
              active
                ? {
                    background: C.elevated,
                    color: C.elevatedInk,
                    boxShadow: C.activeShadow,
                  }
                : { color: C.inkMuted, background: "transparent" }
            }
          >
            {item.name}
          </button>
        )
      })}
    </div>
  )
}

function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
}) {
  const C = useC()
  return (
    <div className="ml-auto flex items-center gap-2">
      <div className="relative w-full sm:w-64">
        <Search
          className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
          style={{ color: C.inkSubtle }}
        />
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className="h-9 w-full rounded-lg border bg-transparent pl-8 pr-3 text-xs outline-none transition-colors placeholder:opacity-70 focus:ring-2"
          style={{
            borderColor: C.border,
            background: C.sunken,
            color: C.ink,
          }}
        />
      </div>
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0"
          style={{
            color: C.inkMuted,
            border: `1px solid ${C.border}`,
            background: C.surface,
          }}
        >
          <X className="h-3 w-3" />
          Clear
        </button>
      )}
    </div>
  )
}

function CountBadge({ count }: { count: number }) {
  const C = useC()
  return (
    <span
      className="rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide tabular-nums"
      style={{
        borderColor: C.border,
        color: C.inkMuted,
        background: C.sunken,
      }}
    >
      {count} {count === 1 ? "match" : "matches"}
    </span>
  )
}

function ControlCard({
  member,
  onOpen,
}: {
  member: StaffControlRow
  onOpen: () => void
}) {
  const C = useC()
  const RoleIcon = ROLE_ICONS[member.role] ?? UserRound
  const displayName = member.fullName ?? member.username

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative flex min-h-[148px] flex-col items-center justify-center rounded-xl border px-4 py-4 text-center transition-all duration-150 ease-out hover:-translate-y-px focus-visible:-translate-y-px focus-visible:outline-none"
      style={{
        background: C.surface,
        borderColor: C.borderStrong,
        boxShadow: C.cardShadow,
      }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-xl opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
        style={{
          background: C.sunken,
          boxShadow: `inset 0 0 0 1px ${C.inkSubtle}, ${C.activeShadow}`,
        }}
      />
      <span
        className="absolute right-2.5 top-2.5 z-10 h-2 w-2 rounded-full"
        title={member.status}
        style={{ background: member.status === "ACTIVE" ? C.pos : C.neg }}
      />
      <span
        className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full"
        style={{
          background: C.elevated,
          color: C.ink,
          boxShadow: C.activeShadow,
        }}
      >
        <RoleIcon className="h-4 w-4" />
      </span>
      <p
        className="relative z-10 mt-2 max-w-full break-words px-1 text-base leading-5 tracking-tight"
        style={{ color: C.ink }}
        title={displayName}
      >
        {displayName}
      </p>
      <p className="relative z-10 mt-0.5 truncate text-xs" style={{ color: C.ink }}>
        {formatLabel(member.role)}
      </p>
      <div
        className="relative z-10 mt-1 text-[10px] tabular-nums"
        style={{ color: C.inkSubtle }}
      >
        <p className="truncate">{staffShiftLabel(member.shift)}</p>
      </div>
    </button>
  )
}

function StaffControlModal({
  member,
  currentUserId,
  onClose,
  onStatusChange,
}: {
  member: StaffControlRow
  currentUserId: string
  onClose: () => void
  onStatusChange: (status: StaffControlRow["status"]) => void
}) {
  const C = useC()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const isSelf = member.id === currentUserId
  const nextStatus = member.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"

  const toggleStatus = () => {
    startTransition(async () => {
      const result =
        nextStatus === "INACTIVE"
          ? await deactivateUser(member.id)
          : await activateUser(member.id)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      onStatusChange(nextStatus)
      toast.success(
        nextStatus === "INACTIVE"
          ? `${member.username} disabled and logged out`
          : `${member.username} enabled`,
      )
      router.refresh()
      onClose()
    })
  }

  return (
    <TransactionModalFrame onClose={onClose} closeDisabled={isPending} compact>
      <TransactionModalHeader
        title="Staff Control"
        onClose={onClose}
        closeDisabled={isPending}
      />

      <div className="max-h-[calc(100dvh-8rem)] overflow-y-auto p-4 sm:max-h-[calc(90dvh-126px)] sm:p-5">
        <div className="mx-auto grid w-full max-w-[452px] gap-3 sm:grid-cols-[repeat(2,minmax(0,220px))]">
          <TransactionSnapshotField
            label="Full Name"
            value={member.fullName ?? "Not set"}
          />
          <TransactionSnapshotField label="Username" value={member.username} />
          <TransactionSnapshotField
            label="Status"
            value={member.status === "ACTIVE" ? "Active" : "Inactive"}
            valueColor={member.status === "ACTIVE" ? C.pos : C.neg}
          />
          <TransactionSnapshotField
            label="Role"
            value={formatLabel(member.role)}
          />
          <TransactionSnapshotField
            label="Shift"
            value={staffShiftLabel(member.shift)}
          />
        </div>
      </div>

      <TransactionModalFooter>
        <SilverButton
          type="button"
          onClick={onClose}
          disabled={isPending}
          className="px-4 py-2 text-sm"
        >
          Back
        </SilverButton>
        <SilverButton
          type="button"
          onClick={toggleStatus}
          disabled={isPending || isSelf}
          className="px-4 py-2 text-sm"
        >
          {isPending
            ? nextStatus === "INACTIVE"
              ? "Disabling..."
              : "Enabling..."
            : nextStatus === "INACTIVE"
              ? "Disable User"
              : "Enable User"}
        </SilverButton>
      </TransactionModalFooter>
    </TransactionModalFrame>
  )
}

function formatLabel(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")
}
