import { NextResponse } from "next/server"
import { pusher } from "@/lib/pusher-server"
import { getSession } from "@/lib/session"

export async function POST(req: Request) {
  const session = await getSession()
  if (!session?.user?.id) {
    return new NextResponse("Unauthorized", { status: 401 })
  }

  const formData = await req.formData()
  const socketId = formData.get("socket_id")?.toString()
  const channelName = formData.get("channel_name")?.toString()
  if (!socketId || !channelName) {
    return new NextResponse("Bad request", { status: 400 })
  }

  // Only allow a user to subscribe to their own private-user-{id} channel.
  if (channelName.startsWith("private-user-")) {
    const targetUserId = channelName.replace("private-user-", "")
    if (targetUserId !== session.user.id) {
      return new NextResponse("Forbidden", { status: 403 })
    }
  }

  const authResponse = pusher.authorizeChannel(socketId, channelName)
  return NextResponse.json(authResponse)
}
