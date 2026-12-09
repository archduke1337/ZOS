import { PortalInvoicePrint } from "@/components/portal/portal-invoice-print"
import { getPortalInvoicePrintData } from "@/lib/appwrite/data-actions"

export default async function PortalInvoicePrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const data = await getPortalInvoicePrintData(id).catch(() => null)
  return <PortalInvoicePrint data={data} />
}
