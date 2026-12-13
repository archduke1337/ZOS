export default function Loading() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4" aria-busy="true">
      <div className="h-10 w-48 animate-pulse rounded bg-muted-bg" />
      <div className="h-64 animate-pulse rounded bg-muted-bg" />
      <div className="h-24 animate-pulse rounded bg-muted-bg" />
    </div>
  )
}
