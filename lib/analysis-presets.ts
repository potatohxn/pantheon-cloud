// Shared constants + types for Financial Analysis presets. No server imports so
// client components can import these freely. The server logic (read / validate /
// write against the Setting key/value table) lives in
// app/(dashboard)/audit/analysis/actions.ts — presets are stored as a JSON blob
// under ANALYSIS_PRESETS_SETTING_KEY, the same pattern used for sidebar
// visibility, role permissions, and marketing suppression windows. No dedicated
// table, so no schema migration.

export const ANALYSIS_PRESETS_SETTING_KEY = "analysis.presets"

export const PRESET_NAME_MAX = 60

// A saved, named set of Facebook Page ids. Selecting a preset on the Financial
// Analysis page applies its pageIds to the existing page filter in one click.
export type AnalysisPreset = {
  id: string
  name: string
  pageIds: string[]
}
