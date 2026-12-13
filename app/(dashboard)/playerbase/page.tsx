import { redirect } from "next/navigation"

// The standalone player-search page was replaced by the global search command
// in the dashboard header (⌘K / the header search icon). Player detail pages
// still live under /playerbase/[playerId]; the bare route just redirects home.
export default function PlayerbasePage() {
  redirect("/dashboard")
}
