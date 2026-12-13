"use client"

import { useCallback, useEffect, useRef } from "react"
import { signOut } from "next-auth/react"
import { channels, events, type UserRevokedPayload } from "@/lib/pusher-events"
import { usePusher } from "@/lib/pusher-client"

// Minimum gap between the cheap fallback status checks (focus/visibility).
// Connected tabs are revoked instantly via the Pusher `userRevoked` event and a
// returning user is caught server-side by the dashboard layout, so this is only
// a low-frequency safety net for a long-idle tab whose socket silently died.
const FOCUS_CHECK_MIN_GAP_MS = 5 * 60_000

export function SessionRevocationGuard({
  userId,
  forceRevoke = false,
}: {
  userId: string
  /** Server already determined this user is revoked — sign out immediately. */
  forceRevoke?: boolean
}) {
  const { reconnectVersion, subscribe } = usePusher()
  const revokingRef = useRef(false)
  const lastCheckRef = useRef(0)

  const revokeSession = useCallback(async () => {
    if (revokingRef.current) return
    revokingRef.current = true
    await signOut({ callbackUrl: "/login?reason=disabled" })
  }, [])

  const checkStatus = useCallback(async () => {
    if (revokingRef.current) return
    try {
      const response = await fetch("/api/session-status", { cache: "no-store" })
      if (!response.ok) {
        await revokeSession()
        return
      }
      const payload = (await response.json()) as { active?: boolean }
      if (!payload.active) {
        await revokeSession()
      }
    } catch {
      // Transient network failure — the next reconnect/focus check or a
      // navigation (server-side layout gate) will catch up. Never log a user
      // out for a flaky fetch.
    }
  }, [revokeSession])

  // Server-side gate already flagged this session as revoked.
  useEffect(() => {
    if (forceRevoke) void revokeSession()
  }, [forceRevoke, revokeSession])

  // Instant revocation for connected tabs. Re-bound whenever the socket
  // reconnects (reconnectVersion changes) so a fresh connection re-subscribes.
  useEffect(() => {
    const channel = subscribe(channels.user(userId))
    const handleRevoked = (payload: UserRevokedPayload) => {
      if (payload.userId === userId) {
        void revokeSession()
      }
    }

    channel?.bind(events.userRevoked, handleRevoked)
    return () => {
      channel?.unbind(events.userRevoked, handleRevoked)
    }
  }, [reconnectVersion, revokeSession, subscribe, userId])

  // A revocation published while the socket was down is NOT replayed by Pusher,
  // so re-check status once each time the connection (re)establishes.
  useEffect(() => {
    if (reconnectVersion === 0) return
    void checkStatus()
  }, [reconnectVersion, checkStatus])

  // Cheap fallback for a long-idle tab: re-verify on focus/visibility, but at
  // most once per FOCUS_CHECK_MIN_GAP_MS so refocusing never hammers the route.
  useEffect(() => {
    const maybeCheck = () => {
      const now = Date.now()
      if (now - lastCheckRef.current < FOCUS_CHECK_MIN_GAP_MS) return
      lastCheckRef.current = now
      void checkStatus()
    }
    const handleFocus = () => maybeCheck()
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") maybeCheck()
    }

    window.addEventListener("focus", handleFocus)
    document.addEventListener("visibilitychange", handleVisibilityChange)
    return () => {
      window.removeEventListener("focus", handleFocus)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [checkStatus])

  return null
}
