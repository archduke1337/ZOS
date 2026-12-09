import { ListPageSkeleton } from "@/components/dashboard/loading-skeleton"

export default function Loading() {
  return (
    <div className="mx-auto max-w-[90rem] px-5 py-16 sm:px-10 lg:px-16">
      <ListPageSkeleton />
    </div>
  )
}
