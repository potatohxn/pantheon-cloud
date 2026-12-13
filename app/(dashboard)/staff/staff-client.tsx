"use client"

import { useMemo, useState, useTransition } from "react"
import { formatInTimeZone } from "date-fns-tz"
import {
  Archive,
  BriefcaseBusiness,
  ClipboardCheck,
  KeyRound,
  ListChecks,
  MessagesSquare,
  Pencil,
  Power,
  PowerOff,
  Search,
  ShieldCheck,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { StaffFormDialog } from "./staff-form-dialog"
import {
  activateUser,
  deactivateUser,
  resetUserPassword,
  updateUser,
} from "./actions"
import { useC } from "@/lib/design/palette"
import {
  ROLE_LABELS,
  STAFF_ROLES,
  roleLabel,
  type RoleName,
} from "@/lib/permission-types"
import { SilverButton } from "@/components/design/surface"
import {
  TransactionModalFooter,
  TransactionModalFrame,
  TransactionModalHeader,
  TransactionSnapshotField,
} from "@/components/transactions/transaction-detail-shell"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  ALL_STAFF_SHIFT_VALUES,
  STAFF_SHIFT_OPTIONS,
  canUseAllShifts,
  staffShiftLabel,
  type StaffShiftSelection,
} from "@/lib/staff-shifts"

type Role = RoleName
// Persisted status. "Closed" is not stored here — it's status INACTIVE plus a
// closedAt marker, surfaced in the UI as a third display status.
type DbStatus = "ACTIVE" | "INACTIVE"
type StaffStatus = "ACTIVE" | "INACTIVE" | "CLOSED"
type StatusFilter = "all" | "ACTIVE" | "INACTIVE"
type RoleFilter = "all" | Role

export type StaffRow = {
  id: string
  fullName: string | null
  username: string
  role: Role
  shift: string | null
  status: DbStatus
  closedAt: string | null
  closedReason: string | null
  createdAt: string
  activeSessions: number
}

// A closed account is INACTIVE + a closedAt marker; show it as "CLOSED".
function displayStatus(member: {
  status: DbStatus
  closedAt: string | null
}): StaffStatus {
  return member.closedAt ? "CLOSED" : member.status
}

type StaffPermissions = {
  canEditStaffDetails: boolean
  canCreateStaff: boolean
  canChangeStaffPassword: boolean
  canChangeStaffPin: boolean
  canToggleStaffActivation: boolean
  canCloseAccounts: boolean
}

const ROLE_FILTERS: { id: RoleFilter; name: string }[] = [
  { id: "all", name: "All Roles" },
  ...STAFF_ROLES.map((role) => ({ id: role, name: ROLE_LABELS[role] })),
]

const STATUS_FILTERS: { id: StatusFilter; name: string }[] = [
  { id: "all", name: "All" },
  { id: "ACTIVE", name: "Active" },
  { id: "INACTIVE", name: "Inactive" },
]

const STATUS_LABELS: Record<StaffStatus, string> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  CLOSED: "Closed",
}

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

export function StaffClient({
  initialStaff,
  currentUserId,
  permissions,
}: {
  initialStaff: StaffRow[]
  currentUserId: string
  permissions: StaffPermissions
}) {
  const C = useC()
  const [staff, setStaff] = useState(initialStaff)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all")
  const [showClosed, setShowClosed] = useState(false)
  const [query, setQuery] = useState("")
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null)

  const filteredStaff = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    return staff.filter((member) => {
      const isClosed = member.closedAt !== null
      // The Closed toggle switches the view: on = only closed accounts (staff who
      // left), off = only active/inactive ones. Closed are never mixed in.
      if (showClosed !== isClosed) return false
      const matchesRole = roleFilter === "all" || member.role === roleFilter
      const matchesQuery =
        normalizedQuery.length === 0 ||
        (member.fullName ?? "").toLowerCase().includes(normalizedQuery) ||
        member.username.toLowerCase().includes(normalizedQuery) ||
        (member.shift ?? "").toLowerCase().includes(normalizedQuery)
      // When viewing closed accounts the Active/Inactive chip doesn't apply.
      const matchesStatus =
        isClosed || statusFilter === "all" || member.status === statusFilter
      return matchesStatus && matchesRole && matchesQuery
    })
  }, [query, roleFilter, showClosed, staff, statusFilter])

  const activeCount = staff.filter(
    (member) => member.closedAt === null && member.status === "ACTIVE",
  ).length
  const inactiveCount = staff.filter(
    (member) => member.closedAt === null && member.status === "INACTIVE",
  ).length
  const closedCount = staff.filter((member) => member.closedAt !== null).length
  const selectedMember =
    staff.find((member) => member.id === selectedMemberId) ?? null

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <div className="flex flex-col items-center gap-1 text-center">
        <h1
          className="text-2xl font-semibold tracking-tight"
          style={{ color: C.ink }}
        >
          Staff Management
        </h1>
        <p className="text-sm" style={{ color: C.inkMuted }}>
          {activeCount} active / {inactiveCount} inactive
          {closedCount > 0 ? ` / ${closedCount} closed` : ""}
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
          <ClosedToggle
            active={showClosed}
            onToggle={() => setShowClosed((value) => !value)}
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
      </div>

      <div
        className="rounded-xl border p-4"
        style={{ background: C.surface, borderColor: C.border }}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ListChecks className="h-4 w-4" style={{ color: C.inkMuted }} />
            <h2 className="text-sm font-semibold" style={{ color: C.ink }}>
              Staff Members
            </h2>
            <CountBadge count={filteredStaff.length} />
          </div>
          {permissions.canCreateStaff && <StaffFormDialog mode="create" />}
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
              <StaffCard
                key={member.id}
                member={member}
                onOpen={() => setSelectedMemberId(member.id)}
              />
            ))}
          </div>
        )}
      </div>

      {selectedMember && (
        <StaffMemberModal
          key={selectedMember.id}
          member={selectedMember}
          currentUserId={currentUserId}
          permissions={permissions}
          onClose={() => setSelectedMemberId(null)}
          onStatusChange={(next) => {
            setStaff((current) =>
              current.map((item) =>
                item.id === selectedMember.id
                  ? {
                      ...item,
                      status: next === "ACTIVE" ? "ACTIVE" : "INACTIVE",
                      closedAt:
                        next === "CLOSED"
                          ? item.closedAt ?? new Date().toISOString()
                          : null,
                      closedReason: next === "CLOSED" ? item.closedReason : null,
                    }
                  : item,
              ),
            )
          }}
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

function ClosedToggle({
  active,
  onToggle,
}: {
  active: boolean
  onToggle: () => void
}) {
  const C = useC()
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={active}
      className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0"
      style={
        active
          ? {
              background: C.elevated,
              color: C.elevatedInk,
              borderColor: C.border,
              boxShadow: C.activeShadow,
            }
          : { color: C.inkMuted, background: C.sunken, borderColor: C.border }
      }
    >
      <Archive className="h-3.5 w-3.5" />
      Closed
    </button>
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

function StaffCard({
  member,
  onOpen,
}: {
  member: StaffRow
  onOpen: () => void
}) {
  const C = useC()
  const RoleIcon = ROLE_ICONS[member.role]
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
        title={STATUS_LABELS[displayStatus(member)]}
        style={{
          background: member.closedAt
            ? C.inkSubtle
            : member.status === "ACTIVE"
              ? C.pos
              : C.neg,
        }}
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
        {formatRole(member.role)}
      </p>
      <div
        className="relative z-10 mt-1 text-[10px] tabular-nums"
        style={{ color: C.inkSubtle }}
      >
        <p className="truncate">{staffShiftLabel(member.shift)}</p>
        {member.activeSessions > 0 && <p>{member.activeSessions} active</p>}
      </div>
    </button>
  )
}

function StaffMemberModal({
  member,
  currentUserId,
  permissions,
  onClose,
  onStatusChange,
}: {
  member: StaffRow
  currentUserId: string
  permissions: StaffPermissions
  onClose: () => void
  onStatusChange: (status: StaffStatus) => void
}) {
  const C = useC()
  const router = useRouter()
  const [mode, setMode] = useState<"details" | "edit" | "reset">("details")
  const [role, setRole] = useState<Role>(member.role)
  const [shift, setShift] = useState<StaffShiftSelection | "">(
    initialShift(member.shift),
  )
  const [status, setStatus] = useState<StaffStatus>(displayStatus(member))
  const [closeReason, setCloseReason] = useState(member.closedReason ?? "")
  const [password, setPassword] = useState("")
  const [pincode, setPincode] = useState("")
  const [isPending, startTransition] = useTransition()
  const isSelf = member.id === currentUserId
  const RoleIcon = ROLE_ICONS[member.role]
  const displayName = member.fullName ?? member.username
  const visibleShiftOptions = STAFF_SHIFT_OPTIONS.filter(
    (option) => option.id !== "all" || canUseAllShifts(role),
  )
  // A closed account can only be reopened (or kept closed) by someone with the
  // close permission; otherwise the dropdown offers Active/Inactive (and Closed
  // when permitted). The server re-checks every transition.
  const statusOptions: { value: StaffStatus; label: string }[] =
    member.closedAt !== null
      ? permissions.canCloseAccounts
        ? [
            { value: "ACTIVE", label: "Active (reopen)" },
            { value: "INACTIVE", label: "Inactive (reopen, logged out)" },
            { value: "CLOSED", label: "Closed" },
          ]
        : []
      : [
          ...(permissions.canToggleStaffActivation
            ? [
                { value: "ACTIVE" as StaffStatus, label: "Active" },
                {
                  value: "INACTIVE" as StaffStatus,
                  label: "Inactive (force logout)",
                },
              ]
            : []),
          ...(permissions.canCloseAccounts
            ? [{ value: "CLOSED" as StaffStatus, label: "Closed (left company)" }]
            : []),
        ]

  const handleToggle = () => {
    const nextStatus = member.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"
    const verb = nextStatus === "INACTIVE" ? "deactivate" : "activate"
    if (!confirm(`${verb[0].toUpperCase() + verb.slice(1)} ${member.username}?`)) {
      return
    }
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
      toast.success(`${member.username} ${verb}d`)
      router.refresh()
    })
  }

  const handleSave = () => {
    if (!shift) {
      toast.error("Select a shift.")
      return
    }
    if (status === "CLOSED" && closeReason.trim().length < 3) {
      toast.error("Enter a reason for closing this account.")
      return
    }
    startTransition(async () => {
      const result = await updateUser(member.id, {
        role,
        shift,
        status,
        closeReason: status === "CLOSED" ? closeReason.trim() : undefined,
      })
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${member.username} updated`)
      onStatusChange(status)
      router.refresh()
      onClose()
    })
  }

  const handleReset = () => {
    startTransition(async () => {
      const result = await resetUserPassword(member.id, {
        password,
        pincode: pincode || undefined,
      })
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success("Password reset; existing sessions revoked")
      router.refresh()
      onClose()
    })
  }

  const title =
    mode === "details"
      ? "Staff Details"
      : mode === "edit"
        ? "Edit Staff"
        : "Reset Password"

  return (
    <TransactionModalFrame onClose={onClose} closeDisabled={isPending} compact>
      <TransactionModalHeader
        title={title}
        onClose={onClose}
        closeDisabled={isPending}
      />

      {mode === "details" && (
        <>
          <div className="max-h-[calc(100dvh-8rem)] overflow-y-auto p-4 sm:max-h-[calc(90dvh-126px)] sm:p-5">
            <div className="mx-auto flex w-full max-w-[452px] flex-col items-center gap-3 pb-3 text-center">
              <span
                className="flex h-10 w-10 items-center justify-center rounded-full"
                style={{
                  background: C.elevated,
                  color: C.ink,
                  boxShadow: C.activeShadow,
                }}
              >
                <RoleIcon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-lg font-semibold" style={{ color: C.ink }}>
                  {displayName}
                </p>
                <p className="text-sm" style={{ color: C.inkMuted }}>
                  {formatRole(member.role)}
                  {member.shift ? ` / ${staffShiftLabel(member.shift)}` : ""}
                </p>
              </div>
            </div>

            <div className="mx-auto grid w-full max-w-[452px] gap-3 sm:grid-cols-[repeat(2,minmax(0,220px))]">
              <TransactionSnapshotField
                label="Full Name"
                value={member.fullName ?? "Not set"}
              />
              <TransactionSnapshotField
                label="Status"
                value={STATUS_LABELS[displayStatus(member)]}
                valueColor={
                  member.closedAt
                    ? C.inkSubtle
                    : member.status === "ACTIVE"
                      ? C.pos
                      : C.neg
                }
              />
              <TransactionSnapshotField
                label="Active Sessions"
                value={member.activeSessions > 0 ? member.activeSessions : "None"}
              />
              <TransactionSnapshotField
                label="Role"
                value={formatRole(member.role)}
              />
              <TransactionSnapshotField
                label="Shift"
                value={staffShiftLabel(member.shift)}
              />
              <TransactionSnapshotField
                label="Created"
                value={formatInTimeZone(
                  new Date(member.createdAt),
                  "Asia/Dhaka",
                  "d MMM yyyy",
                )}
              />
              <TransactionSnapshotField
                label="Username"
                value={member.username}
              />
              {member.closedAt && (
                <TransactionSnapshotField
                  label="Closed On"
                  value={formatInTimeZone(
                    new Date(member.closedAt),
                    "Asia/Dhaka",
                    "d MMM yyyy",
                  )}
                />
              )}
              {member.closedAt && (
                <TransactionSnapshotField
                  label="Close Reason"
                  value={member.closedReason ?? "Not recorded"}
                />
              )}
            </div>
          </div>

          <TransactionModalFooter>
            {permissions.canEditStaffDetails && (
              <SilverButton
                type="button"
                onClick={() => setMode("edit")}
                disabled={isPending}
                className="px-4 py-2 text-sm"
              >
                <Pencil className="h-4 w-4" />
                Edit
              </SilverButton>
            )}
            {(permissions.canChangeStaffPassword ||
              permissions.canChangeStaffPin) && (
              <SilverButton
                type="button"
                onClick={() => setMode("reset")}
                disabled={isPending}
                className="px-4 py-2 text-sm"
              >
                <KeyRound className="h-4 w-4" />
                Reset
              </SilverButton>
            )}
            {permissions.canToggleStaffActivation && !member.closedAt && (
              <SilverButton
                type="button"
                disabled={isPending || isSelf}
                onClick={handleToggle}
                className="px-4 py-2 text-sm"
              >
                {member.status === "ACTIVE" ? (
                  <>
                    <PowerOff className="h-4 w-4" />
                    Disable
                  </>
                ) : (
                  <>
                    <Power className="h-4 w-4" />
                    Enable
                  </>
                )}
              </SilverButton>
            )}
          </TransactionModalFooter>
        </>
      )}

      {mode === "edit" && (
        <>
          <div className="space-y-4 p-5">
            <ModalField label="Role">
              <Select
                value={role}
                onValueChange={(value) => {
                  const nextRole = value as Role
                  setRole(nextRole)
                  if (shift === "all" && !canUseAllShifts(nextRole)) {
                    setShift("")
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLE_FILTERS.filter((item) => item.id !== "all").map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </ModalField>
            <ModalField label="Shift">
              <Select
                value={shift}
                onValueChange={(value) => setShift(value as StaffShiftSelection)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select shift" />
                </SelectTrigger>
                <SelectContent>
                  {visibleShiftOptions.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </ModalField>
            {statusOptions.length > 0 && (
              <ModalField label="Status">
                <Select
                  value={status}
                  onValueChange={(value) => setStatus(value as StaffStatus)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {statusOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </ModalField>
            )}
            {status === "CLOSED" && (
              <ModalField label="Reason for closing">
                <Textarea
                  value={closeReason}
                  onChange={(event) => setCloseReason(event.target.value)}
                  placeholder="e.g. Left the company"
                  rows={3}
                  maxLength={500}
                  disabled={isPending || !permissions.canCloseAccounts}
                />
              </ModalField>
            )}
          </div>

          <TransactionModalFooter>
            <SilverButton
              type="button"
              onClick={() => setMode("details")}
              disabled={isPending}
              className="px-4 py-2 text-sm"
            >
              Back
            </SilverButton>
            <SilverButton
              type="button"
              onClick={handleSave}
              disabled={isPending}
              className="px-4 py-2 text-sm"
            >
              {isPending ? "Saving..." : "Save"}
            </SilverButton>
          </TransactionModalFooter>
        </>
      )}

      {mode === "reset" && (
        <>
          <div className="space-y-4 p-5">
            <ModalField label="New password">
              <Input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 6 characters"
                disabled={!permissions.canChangeStaffPassword}
              />
            </ModalField>
            <ModalField label="New PIN (optional)">
              <Input
                inputMode="numeric"
                pattern="\d{4}"
                maxLength={4}
                value={pincode}
                onChange={(event) =>
                  setPincode(event.target.value.replace(/\D/g, "").slice(0, 4))
                }
                placeholder="0000"
                disabled={!permissions.canChangeStaffPin}
              />
            </ModalField>
          </div>

          <TransactionModalFooter>
            <SilverButton
              type="button"
              onClick={() => setMode("details")}
              disabled={isPending}
              className="px-4 py-2 text-sm"
            >
              Back
            </SilverButton>
            <SilverButton
              type="button"
              onClick={handleReset}
              disabled={
                isPending ||
                !permissions.canChangeStaffPassword ||
                password.length < 6 ||
                (Boolean(pincode) && !permissions.canChangeStaffPin)
              }
              className="px-4 py-2 text-sm"
            >
              {isPending ? "Resetting..." : "Reset Password"}
            </SilverButton>
          </TransactionModalFooter>
        </>
      )}
    </TransactionModalFrame>
  )
}

function ModalField({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
    </div>
  )
}

function formatRole(value: string) {
  return roleLabel(value)
}

function initialShift(value: string | null): StaffShiftSelection | "" {
  return (ALL_STAFF_SHIFT_VALUES as readonly string[]).includes(value ?? "")
    ? (value as StaffShiftSelection)
    : ""
}
