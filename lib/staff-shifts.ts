export const STAFF_SHIFT_VALUES = ["morning", "evening", "night"] as const
export const ALL_STAFF_SHIFT_VALUES = [...STAFF_SHIFT_VALUES, "all"] as const

export type StaffShift = (typeof STAFF_SHIFT_VALUES)[number]
export type StaffShiftSelection = (typeof ALL_STAFF_SHIFT_VALUES)[number]

export const STAFF_SHIFT_OPTIONS: {
  id: StaffShiftSelection
  name: string
}[] = [
  { id: "morning", name: "Morning" },
  { id: "evening", name: "Evening" },
  { id: "night", name: "Night" },
  { id: "all", name: "All Shifts" },
]

export function canUseAllShifts(role: string) {
  return role === "ADMIN" || role === "SUPER_ADMIN"
}

export function staffShiftLabel(value: string | null | undefined) {
  if (!value) return "No shift"
  return STAFF_SHIFT_OPTIONS.find((option) => option.id === value)?.name ?? value
}
