import Link from "next/link"
import { Button } from "@/components/ui/button"

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-sm font-medium text-muted-foreground">404</p>
      <h1 className="text-3xl font-semibold">This page does not exist</h1>
      <p className="max-w-md text-muted-foreground">
        The link may be out of date, or the record it pointed at was deleted. Nothing was changed.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild><Link href="/">Go to the dashboard</Link></Button>
        <Button asChild variant="outline"><Link href="/login">Sign in again</Link></Button>
      </div>
    </main>
  )
}
