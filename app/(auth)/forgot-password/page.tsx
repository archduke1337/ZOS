import { connection } from "next/server"
import { redirect } from "next/navigation"
import { workspaceDestination } from "@/lib/auth/guards"
import { ResetRequestForm } from "@/components/auth/reset-request-form"

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ redirect?: string }> }) {
  await connection()
  const destination = await workspaceDestination()
  if (destination !== "/login") redirect(destination)
  const params = await searchParams
  return <ResetRequestForm redirectPath={params.redirect} />
}
