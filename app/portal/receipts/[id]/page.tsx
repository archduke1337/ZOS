import { PortalPaymentReceipt } from "@/components/portal/portal-payment-receipt"
import { getPortalPaymentReceipt } from "@/lib/appwrite/data-actions"

export default async function PortalPaymentReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const data = await getPortalPaymentReceipt(id).catch(() => null)
  return <PortalPaymentReceipt data={data} />
}
