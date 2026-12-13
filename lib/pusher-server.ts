import Pusher from "pusher"
import { isPusherConfigured } from "@/lib/env"
export { channels, events } from "@/lib/pusher-events"

const globalForPusher = globalThis as unknown as {
  pusher: Pusher | undefined
}

export const pusher =
  globalForPusher.pusher ??
  new Pusher({
    appId: process.env.PUSHER_APP_ID ?? "",
    key: process.env.PUSHER_KEY ?? "",
    secret: process.env.PUSHER_SECRET ?? "",
    cluster: process.env.PUSHER_CLUSTER ?? "",
    useTLS: true,
  })

if (process.env.NODE_ENV !== "production") {
  globalForPusher.pusher = pusher
}

export async function publishRealtimeEvent(
  channel: string,
  event: string,
  payload: Record<string, unknown>,
) {
  if (!isPusherConfigured) return
  await pusher.trigger(channel, event, payload)
}
