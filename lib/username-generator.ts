/**
 * Player username generator — ports the old FIRLAS-PAGECODE+CL-NN convention.
 *
 * Algorithm:
 *   first  = first 3 chars of name part 0, uppercase, padded to 3 with X
 *   last   = first 3 chars of name parts[1..].join(""), uppercase, padded with X; "XXX" if none
 *   pageShortCode = first letter of each word in pageName, uppercase
 *   base   = `${first}${last}-${pageShortCode}CL`
 *   final  = `${base}-${NN}` where NN is the lowest-unused two-digit sequence
 *
 * Examples:
 *   "John Doe"           on "BD Sports Hub"  → JOHDOE-BSHCL-01
 *   "Jane"               on "Cricket Khan"   → JANXXX-CKCL-01
 *   "Ali Khan Reza"      on "Some Page"      → ALIKHA-SPCL-01
 */

function alphanumericOnly(s: string): string {
  return s.replace(/[^A-Za-z0-9]/g, "")
}

export function generateUsernameBase(name: string, pageName: string): string {
  const cleaned = name.trim().replace(/\s+/g, " ")
  const parts = cleaned.split(" ").filter(Boolean)
  const firstWord = alphanumericOnly(parts[0] ?? "")
  const restWord = alphanumericOnly(parts.slice(1).join(""))
  const first = firstWord.slice(0, 3).toUpperCase().padEnd(3, "X")
  const last = restWord ? restWord.slice(0, 3).toUpperCase().padEnd(3, "X") : "XXX"

  const pageShortCode = pageName
    .trim()
    .split(/\s+/)
    .map((w) => (alphanumericOnly(w)[0] ?? "").toUpperCase())
    .join("")
    .slice(0, 6) // safety cap

  return `${first}${last}-${pageShortCode}CL`
}

/**
 * Given a base + the set of usernames already-taken sharing that base,
 * return the next available `${base}-${NN}` (NN = 01, 02, ...). NN may
 * exceed 99 if many collisions — falls back to 3+ digits, still padded.
 */
export function nextSequencedUsername(
  base: string,
  taken: Iterable<string | null | undefined>,
): string {
  const used = new Set<number>()
  for (const u of taken) {
    if (!u) continue
    const m = /-(\d+)$/.exec(u)
    if (m && u.startsWith(`${base}-`)) {
      used.add(parseInt(m[1], 10))
    }
  }
  let n = 1
  while (used.has(n)) n++
  return `${base}-${String(n).padStart(2, "0")}`
}
