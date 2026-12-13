import { AuthPage } from "@/components/ui/auth-page"

export const metadata = { title: "Login" }

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const reason = typeof params.reason === "string" ? params.reason : undefined
  return <AuthPage reason={reason} />
}
