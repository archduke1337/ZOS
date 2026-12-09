import { DashboardLayout } from "@/components/dashboard/dashboard-layout"

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return <DashboardLayout>{children}</DashboardLayout>
}
