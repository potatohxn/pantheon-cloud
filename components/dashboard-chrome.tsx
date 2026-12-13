"use client"

export const DASHBOARD_MOBILE_NAV_TOGGLE = "dashboard:mobile-nav-toggle"

export function toggleMobileNav() {
  dispatchDashboardEvent(DASHBOARD_MOBILE_NAV_TOGGLE)
}

function dispatchDashboardEvent(type: string) {
  if (typeof window === "undefined") return
  window.dispatchEvent(new Event(type))
}
