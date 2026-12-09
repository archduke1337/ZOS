import { InvoicePrint } from "@/components/invoices/invoice-print"
import { requireWorkspacePage } from "@/lib/workspaces/current"
import { getInvoiceActivePaymentLink, getMyClient } from "@/lib/appwrite/data-actions"
import { getSessionRoleName } from "@/lib/auth/guards"
import { isStaffRole } from "@/lib/auth/capabilities"
import { redirect } from "next/navigation"

export default async function InvoicePrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const workspace = await requireWorkspacePage()
  // Staff-only sheet (it drives staff actions). Portal-only users get a
  // clear bounce to their own invoices instead of a cryptic data error.
  const [roleName, portalClient] = await Promise.all([
    getSessionRoleName().catch(() => null),
    getMyClient().catch(() => null),
  ])
  if (portalClient && !isStaffRole(roleName)) redirect("/portal/invoices")
  const paymentLink = await getInvoiceActivePaymentLink(id).catch(() => null)
  return <InvoicePrint invoiceId={id} workspaceName={workspace.name} paymentLinkUrl={paymentLink?.url ?? undefined} />
}
