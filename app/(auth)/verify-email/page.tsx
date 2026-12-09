import { VerifyEmailForm } from "@/components/auth/verify-email-form"

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ userId?: string; secret?: string }> }) {
  const params = await searchParams
  return (
    <VerifyEmailForm
      userId={typeof params.userId === "string" ? params.userId : ""}
      secret={typeof params.secret === "string" ? params.secret : ""}
    />
  )
}
