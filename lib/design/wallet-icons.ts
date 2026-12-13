// Brand-coloured wallet identity registry. Each entry defines how a wallet name
// is rendered as a small circular chip across the app (list card, profile
// header, detail modal, activity rows). Names are matched case-insensitively
// and after stripping non-alphanumerics, so "Cash App" / "cashapp" / "CASHAPP"
// all resolve to the same brand.
//
// Why this is allowed brand colour despite the "no coloured surfaces" rule: a
// wallet icon is *data identity* (which platform is this money on),
// not an action surface. It plays the same role as a status dot or a deposit /
// redeem amount colour — the colour carries information.
//
// To add a new brand: drop a new entry below keyed by the canonical slug.

export type WalletBrand = {
  /** Display label, e.g. "Cash App" — only used in tooltips. */
  label: string
  /** Linear-gradient string for the chip background. */
  background: string
  /** Ink on top of the background — pick contrasting white/near-black. */
  ink: string
  /** 1–2 character glyph rendered centred. Single emoji or short text. */
  glyph: string
}

const BRANDS: Record<string, WalletBrand> = {
  cashapp: {
    label: "Cash App",
    background: "linear-gradient(180deg, #00d54b 0%, #00a83b 100%)",
    ink: "#ffffff",
    glyph: "$",
  },
  chime: {
    label: "Chime",
    background: "linear-gradient(180deg, #1ec862 0%, #0e9d4d 100%)",
    ink: "#ffffff",
    glyph: "Ch",
  },
  crypto: {
    label: "Crypto",
    background: "linear-gradient(180deg, #f7931a 0%, #c2710d 100%)",
    ink: "#ffffff",
    glyph: "₿",
  },
  // Alias: the live service is named "Cryptocurrency" → canonicalizes to
  // "cryptocurrency", which must match here (and child wallets inherit it).
  cryptocurrency: {
    label: "Cryptocurrency",
    background: "linear-gradient(180deg, #f7931a 0%, #c2710d 100%)",
    ink: "#ffffff",
    glyph: "₿",
  },
  paypal: {
    label: "PayPal",
    background: "linear-gradient(180deg, #003087 0%, #001e57 100%)",
    ink: "#ffffff",
    glyph: "P",
  },
  venmo: {
    label: "Venmo",
    background: "linear-gradient(180deg, #3d95ce 0%, #2e7aa8 100%)",
    ink: "#ffffff",
    glyph: "V",
  },
  zelle: {
    label: "Zelle",
    background: "linear-gradient(180deg, #6d1ed4 0%, #4f129e 100%)",
    ink: "#ffffff",
    glyph: "Z",
  },
  stripe: {
    label: "Stripe",
    background: "linear-gradient(180deg, #635bff 0%, #4b46d1 100%)",
    ink: "#ffffff",
    glyph: "S",
  },
}

function canonicalize(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "")
}

/**
 * Resolve a wallet name to a brand entry, walking up the parent service chain
 * via `parentName`. Returns `null` when nothing matches — the caller should
 * fall back to the generic silver-chip + initials treatment.
 */
export function resolveWalletBrand(
  name: string,
  parentName?: string | null,
): WalletBrand | null {
  const direct = BRANDS[canonicalize(name)]
  if (direct) return direct
  if (parentName) {
    const inherited = BRANDS[canonicalize(parentName)]
    if (inherited) return inherited
  }
  return null
}

export function getInitials(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9 ]/g, " ").trim()
  if (!cleaned) return "—"
  const parts = cleaned.split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}
