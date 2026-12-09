import { MagicLogin } from "@/components/auth/magic-login"

export default async function MagicLoginPage({ searchParams }: { searchParams: Promise<{ tokenId?: string; userId?: string; secret?: string }> }) {
  const params = await searchParams
  return (
    <MagicLogin
      tokenId={typeof params.tokenId === "string" ? params.tokenId : typeof params.userId === "string" ? params.userId : ""}
      secret={typeof params.secret === "string" ? params.secret : ""}
    />
  )
}
