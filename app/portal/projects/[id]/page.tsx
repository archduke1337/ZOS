import { PortalProjectDetail } from "@/components/portal/portal-project-detail"

export default async function PortalProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <PortalProjectDetail projectId={id} />
}
