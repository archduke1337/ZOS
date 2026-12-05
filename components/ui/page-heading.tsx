import type { ReactNode } from "react"

export function PageHeading({ title, description }: { title: ReactNode; description?: ReactNode }) {
  return (
    <div className="min-w-0 space-y-2">
      <h1 className="break-words text-4xl font-normal leading-none tracking-tight sm:text-5xl">{title}</h1>
      {description && <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">{description}</p>}
    </div>
  )
}
