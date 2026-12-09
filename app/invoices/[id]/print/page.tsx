import { InvoicePrint } from "@/components/invoices/invoice-print"
import { requireWorkspacePage } from "@/lib/workspaces/current"

export default async function InvoicePrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const workspace = await requireWorkspacePage()
  return <InvoicePrint invoiceId={id} workspaceName={workspace.name} />
}
