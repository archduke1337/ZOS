import { cn } from "@/lib/utils"

/** Fixed brand asset (square logo); decorative alt since adjacent text names the workspace. */
export function Logo({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- fixed brand asset, square logo
    <img src="/logo.png" alt="" className={cn("h-9 w-9 shrink-0 rounded-md object-contain", className)} />
  )
}
