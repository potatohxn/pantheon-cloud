export function formatAmount(value: number) {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
}

export function formatCompactAmount(value: number) {
  if (Math.abs(value) < 1000) return formatAmount(value)
  return `${(value / 1000).toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  })}k`
}
