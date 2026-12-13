const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const MONTH = 30 * DAY
const YEAR = 365 * DAY

/**
 * Compact "time ago" label, e.g. "1 hour ago", "3 days ago", "2 months ago".
 */
export function formatRelativeTime(
  value: Date | string | number,
  now: Date = new Date(),
): string {
  const date = value instanceof Date ? value : new Date(value)
  const diff = now.getTime() - date.getTime()

  if (diff < MINUTE) return "Just now"

  const [amount, unit] =
    diff < HOUR
      ? [diff / MINUTE, "minute"]
      : diff < DAY
        ? [diff / HOUR, "hour"]
        : diff < MONTH
          ? [diff / DAY, "day"]
          : diff < YEAR
            ? [diff / MONTH, "month"]
            : [diff / YEAR, "year"]

  const n = Math.floor(amount)
  return `${n} ${n === 1 ? unit : `${unit}s`} ago`
}
