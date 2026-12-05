import { connection } from "next/server"
import { Home } from "@/components/marketing/home"
import { getSignupMode } from "@/lib/auth/signup-policy"

export default async function HomePage() {
  await connection()
  return <Home mode={getSignupMode()} />
}
