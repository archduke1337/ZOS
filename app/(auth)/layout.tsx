import type { ReactNode } from "react"
import { AccountPage } from "@/components/auth/account-page"

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <AccountPage>{children}</AccountPage>
}
