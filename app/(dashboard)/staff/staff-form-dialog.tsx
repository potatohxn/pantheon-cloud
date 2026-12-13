"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { Plus, KeyRound, Pencil } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SilverButton } from "@/components/design/surface"
import {
  TransactionModalFooter,
  TransactionModalFrame,
  TransactionModalHeader,
} from "@/components/transactions/transaction-detail-shell"
import { createUser, updateUser, resetUserPassword } from "./actions"
import {
  ALL_STAFF_SHIFT_VALUES,
  STAFF_SHIFT_OPTIONS,
  canUseAllShifts,
  type StaffShiftSelection,
} from "@/lib/staff-shifts"
import {
  ROLE_LABELS,
  STAFF_ROLES,
  type StaffRoleName,
} from "@/lib/permission-types"

type Role = StaffRoleName

type StaffMember = {
  id: string
  username: string
  role: Role
  shift: string | null
  status: "ACTIVE" | "INACTIVE"
}

function initialShift(value: string | null | undefined): StaffShiftSelection | "" {
  return (ALL_STAFF_SHIFT_VALUES as readonly string[]).includes(value ?? "")
    ? (value as StaffShiftSelection)
    : ""
}

type Props =
  | { mode: "create"; user?: undefined; trigger?: React.ReactNode }
  | { mode: "edit"; user: StaffMember; trigger?: React.ReactNode }
  | { mode: "reset-password"; user: StaffMember; trigger?: React.ReactNode }

export function StaffFormDialog(props: Props) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [fullName, setFullName] = useState("")
  const [username, setUsername] = useState(props.mode === "create" ? "" : props.user.username)
  const [password, setPassword] = useState("")
  const [pincode, setPincode] = useState("")
  const [role, setRole] = useState<Role>(props.mode === "create" ? "EXECUTIVE" : props.user.role)
  const [shift, setShift] = useState<StaffShiftSelection | "">(
    props.mode === "create" ? "" : initialShift(props.user.shift),
  )
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">(
    props.mode === "edit" ? props.user.status : "ACTIVE",
  )
  const [isPending, startTransition] = useTransition()
  const visibleShiftOptions = STAFF_SHIFT_OPTIONS.filter(
    (option) => option.id !== "all" || canUseAllShifts(role),
  )

  const reset = () => {
    if (props.mode === "create") {
      setFullName("")
      setUsername("")
    }
    setPassword("")
    setPincode("")
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if ((props.mode === "create" || props.mode === "edit") && !shift) {
      toast.error("Select a shift.")
      return
    }
    startTransition(async () => {
      let result:
        | { success: true; userId?: string }
        | { error: string }
      if (props.mode === "create") {
        result = await createUser({
          fullName,
          username,
          password,
          pincode,
          role,
          shift: shift as StaffShiftSelection,
        })
      } else if (props.mode === "edit") {
        result = await updateUser(props.user.id, {
          role,
          shift: shift as StaffShiftSelection,
          status,
        })
      } else {
        result = await resetUserPassword(props.user.id, {
          password,
          pincode: pincode || undefined,
        })
      }
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(
        props.mode === "create"
          ? "User created"
          : props.mode === "edit"
            ? "User updated"
            : "Password reset; existing sessions revoked",
      )
      setOpen(false)
      reset()
      router.refresh()
    })
  }

  const triggerNode =
    props.trigger ??
    (props.mode === "create" ? (
      <SilverButton type="button" className="px-4 py-2 text-sm">
        <Plus className="h-4 w-4" />
        Add Staff
      </SilverButton>
    ) : props.mode === "edit" ? (
      <SilverButton type="button" aria-label="Edit" className="h-9 px-3">
        <Pencil className="h-4 w-4" />
      </SilverButton>
    ) : (
      <SilverButton type="button" aria-label="Reset password" className="h-9 px-3">
        <KeyRound className="h-4 w-4" />
      </SilverButton>
    ))

  return (
    <>
      <span className="contents" onClick={() => setOpen(true)}>
        {triggerNode}
      </span>
      {open && (
        <TransactionModalFrame
          onClose={() => setOpen(false)}
          closeDisabled={isPending}
          compact
        >
          <TransactionModalHeader
            title={
              props.mode === "create"
                ? "Add Staff Member"
                : props.mode === "edit"
                  ? `Edit ${props.user.username}`
                  : `Reset Password`
            }
            onClose={() => setOpen(false)}
            closeDisabled={isPending}
          />
        <form onSubmit={handleSubmit}>
          <div className="space-y-4 p-5">
            <p className="text-sm text-muted-foreground">
              {props.mode === "create"
                ? "Full name, username, password, and 4-digit PIN are required."
                : props.mode === "edit"
                  ? "Update role, shift, and active status."
                  : `Set a new password for ${props.user.username}. Existing sessions will be revoked.`}
            </p>
            {props.mode === "create" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="full-name">Full Name</Label>
                  <Input
                    id="full-name"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    placeholder="e.g. John Smith"
                    autoFocus
                    required
                    disabled={isPending}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="username">Username</Label>
                  <Input
                    id="username"
                    value={username}
                    onChange={(event) =>
                      setUsername(
                        event.target.value.toLowerCase().replace(/[^a-z]/g, ""),
                      )
                    }
                    placeholder="e.g. salman"
                    pattern="[A-Za-z]+"
                    required
                    disabled={isPending}
                  />
                </div>
              </>
            )}

            {(props.mode === "create" || props.mode === "reset-password") && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="≥6 characters"
                    required
                    disabled={isPending}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="pincode">
                    4-digit PIN{props.mode === "reset-password" ? " (optional)" : ""}
                  </Label>
                  <Input
                    id="pincode"
                    inputMode="numeric"
                    pattern="\d{4}"
                    maxLength={4}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    placeholder="0000"
                    required={props.mode === "create"}
                    disabled={isPending}
                  />
                </div>
              </>
            )}

            {(props.mode === "create" || props.mode === "edit") && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="role">Role</Label>
                  <Select
                    value={role}
                    onValueChange={(value) => {
                      const nextRole = value as Role
                      setRole(nextRole)
                      if (shift === "all" && !canUseAllShifts(nextRole)) {
                        setShift("")
                      }
                    }}
                    disabled={isPending}
                  >
                    <SelectTrigger id="role">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STAFF_ROLES.map((r) => (
                        <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="shift">Shift</Label>
                  <Select
                    value={shift}
                    onValueChange={(value) => setShift(value as StaffShiftSelection)}
                    disabled={isPending}
                  >
                    <SelectTrigger id="shift">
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
                </div>
              </>
            )}

            {props.mode === "edit" && (
              <div className="space-y-2">
                <Label htmlFor="status">Status</Label>
                <Select
                  value={status}
                  onValueChange={(v) => setStatus(v as "ACTIVE" | "INACTIVE")}
                  disabled={isPending}
                >
                  <SelectTrigger id="status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">ACTIVE</SelectItem>
                    <SelectItem value="INACTIVE">INACTIVE (force logout)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <TransactionModalFooter>
            <SilverButton
              type="button"
              onClick={() => setOpen(false)}
              disabled={isPending}
              className="px-4 py-2 text-sm"
            >
              Cancel
            </SilverButton>
            <SilverButton
              type="submit"
              disabled={isPending}
              className="px-4 py-2 text-sm"
            >
              {isPending
                ? "Saving..."
                : props.mode === "create"
                  ? "Create"
                  : props.mode === "edit"
                    ? "Save"
                    : "Reset"}
            </SilverButton>
          </TransactionModalFooter>
        </form>
        </TransactionModalFrame>
      )}
    </>
  )
}
