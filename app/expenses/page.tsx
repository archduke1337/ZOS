import { DashboardLayout } from "@/components/dashboard/dashboard-layout"
import { ExpensesPage } from "@/components/expenses/expenses-page"

export default function Expenses() {
  return (
    <DashboardLayout>
      <ExpensesPage />
    </DashboardLayout>
  )
}
