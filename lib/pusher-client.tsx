"use client"

import type PusherClient from "pusher-js"
import type { Channel } from "pusher-js"
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"

type PusherCtx = {
  pusher: PusherClient | null
  connectionState: string
  isConnected: boolean
  reconnectVersion: number
  subscribe: (channelName: string) => Channel | null
}

const PusherContext = createContext<PusherCtx>({
  pusher: null,
  connectionState: "disabled",
  isConnected: false,
  reconnectVersion: 0,
  subscribe: () => null,
})

export function PusherProvider({ children }: { children: React.ReactNode }) {
  const [pusher, setPusher] = useState<PusherClient | null>(null)
  const [connectionState, setConnectionState] = useState("disabled")
  const [reconnectVersion, setReconnectVersion] = useState(0)
  const channelsRef = useRef<Map<string, Channel>>(new Map())

  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_PUSHER_KEY
    const cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER
    if (!key || !cluster) {
      // Pusher not configured — render children, broadcast features inert.
      return
    }

    const pusherKey = key
    const pusherCluster = cluster
    const channels = channelsRef.current
    let disposed = false
    let client: PusherClient | null = null
    let hasConnectedOnce = false
    let reconnectWatchdog: ReturnType<typeof setInterval> | null = null
    // Timestamp of the last inbound traffic (incl. pong) and the moment the tab
    // was last hidden — used to detect "zombie" sockets after sleep/background.
    let lastActivityAt = Date.now()
    let hiddenAt: number | null = null

    // pusher-js pings after ACTIVITY_TIMEOUT of silence and gives up after
    // PONG_TIMEOUT, so a dead socket is detected within ~40s instead of the
    // ~150s defaults. A socket that's "connected" but silent for longer than
    // this is treated as a zombie and force-reconnected.
    const ACTIVITY_TIMEOUT_MS = 30_000
    const PONG_TIMEOUT_MS = 10_000
    const STALE_THRESHOLD_MS = 60_000

    async function connect() {
      const { default: PusherBrowserClient } = await import("pusher-js")
      if (disposed) return

      client = new PusherBrowserClient(pusherKey, {
        cluster: pusherCluster,
        authEndpoint: "/api/pusher/auth",
        activityTimeout: ACTIVITY_TIMEOUT_MS,
        pongTimeout: PONG_TIMEOUT_MS,
      })
      setConnectionState(client.connection.state)

      const handleStateChange = ({
        current,
      }: {
        previous: string
        current: string
      }) => {
        setConnectionState(current)
      }
      const handleConnected = () => {
        setConnectionState("connected")
        lastActivityAt = Date.now()
        if (hasConnectedOnce) {
          // A fresh reconnect — bump so subscribers resync any missed events.
          setReconnectVersion((version) => version + 1)
        }
        hasConnectedOnce = true
      }
      const handleMessage = () => {
        lastActivityAt = Date.now()
      }
      // Drop a possibly-dead socket and establish a fresh one. The subsequent
      // "connected" event bumps reconnectVersion, driving a catch-up refresh.
      const forceReconnect = () => {
        if (disposed || !client) return
        lastActivityAt = Date.now()
        client.disconnect()
        client.connect()
      }
      const ensureConnected = () => {
        if (disposed || !client) return
        const state = client.connection.state
        if (state !== "connected" && state !== "connecting") {
          client.connect()
          return
        }
        // Connection claims to be alive but has been silent far longer than the
        // ping interval — almost certainly a zombie left over from sleep.
        if (
          state === "connected" &&
          Date.now() - lastActivityAt > STALE_THRESHOLD_MS
        ) {
          forceReconnect()
        }
      }
      // Fired when the tab becomes visible / focused / regains network. After a
      // long hidden stretch the socket is suspect, so reconnect from scratch.
      const handleResume = () => {
        if (disposed || !client) return
        const wasHiddenLong =
          hiddenAt !== null && Date.now() - hiddenAt > ACTIVITY_TIMEOUT_MS
        hiddenAt = null
        const state = client.connection.state
        if (state !== "connected" && state !== "connecting") {
          client.connect()
          return
        }
        if (state === "connected" && wasHiddenLong) {
          forceReconnect()
        }
      }
      const handleVisibilityChange = () => {
        if (document.visibilityState === "hidden") {
          hiddenAt = Date.now()
        } else {
          handleResume()
        }
      }

      client.connection.bind("state_change", handleStateChange)
      client.connection.bind("connected", handleConnected)
      client.connection.bind("message", handleMessage)
      window.addEventListener("online", handleResume)
      window.addEventListener("focus", handleResume)
      window.addEventListener("pageshow", handleResume)
      document.addEventListener("visibilitychange", handleVisibilityChange)
      reconnectWatchdog = setInterval(ensureConnected, 15_000)
      setPusher(client)

      return () => {
        client?.connection.unbind("state_change", handleStateChange)
        client?.connection.unbind("connected", handleConnected)
        client?.connection.unbind("message", handleMessage)
        window.removeEventListener("online", handleResume)
        window.removeEventListener("focus", handleResume)
        window.removeEventListener("pageshow", handleResume)
        document.removeEventListener("visibilitychange", handleVisibilityChange)
      }
    }

    let cleanupConnectionListeners: (() => void) | undefined
    void connect().then((cleanup) => {
      cleanupConnectionListeners = cleanup
    })

    return () => {
      disposed = true
      cleanupConnectionListeners?.()
      if (reconnectWatchdog) clearInterval(reconnectWatchdog)
      channels.clear()
      client?.disconnect()
    }
  }, [])

  const subscribe = useCallback(
    (channelName: string): Channel | null => {
      if (!pusher) return null
      const existing = channelsRef.current.get(channelName)
      if (existing) return existing
      const ch = pusher.subscribe(channelName)
      channelsRef.current.set(channelName, ch)
      return ch
    },
    [pusher],
  )

  const value = useMemo(
    () => ({
      pusher,
      connectionState,
      isConnected: connectionState === "connected",
      reconnectVersion,
      subscribe,
    }),
    [connectionState, pusher, reconnectVersion, subscribe],
  )

  return (
    <PusherContext.Provider value={value}>
      {children}
    </PusherContext.Provider>
  )
}

export function usePusher() {
  return useContext(PusherContext)
}
