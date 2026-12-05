import Link from "next/link"
import { ArrowUpRight, CalendarDays, FileText, FolderKanban, UsersRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { SignupMode } from "@/lib/auth/signup-policy"

const areas = [
  { title: "Client management", summary: "Maintain client records, prepare quotes, and give contacts access to a dedicated portal.", Icon: UsersRound },
  { title: "Project delivery", summary: "Plan milestones, assign work, and track progress across engagements.", Icon: FolderKanban },
  { title: "Team operations", summary: "Review workloads and log time against the work your team delivers.", Icon: CalendarDays },
  { title: "Billing and budgets", summary: "Track project costs, issue invoices, and record payments.", Icon: FileText },
]

export function Home({ mode, canCreateOrganization }: { mode: SignupMode; canCreateOrganization: boolean }) {
  const destination = canCreateOrganization ? "/organizations/new" : mode === "closed" ? "/login" : "/signup"
  const action = canCreateOrganization ? "Create a workspace" : mode === "closed" ? "Sign in" : mode === "invite" ? "Join with an invitation" : "Create an account"

  return (
    <div className="mx-auto max-w-[90rem] px-5 sm:px-10 lg:px-16">
      <header className="flex items-center justify-between gap-4 border-b py-5">
        <Link href="/" className="text-lg font-semibold tracking-tight">ZOS</Link>
        <nav aria-label="Main navigation" className="flex items-center gap-4 sm:gap-7">
          <a href="#product" className="text-sm underline-offset-4 hover:underline">Product</a>
          <Button asChild variant="outline"><Link href="/login">Sign in</Link></Button>
        </nav>
      </header>
      <main>
        <section className="grid items-end gap-8 border-b border-foreground pb-14 pt-16 md:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)] md:gap-12 md:pb-20 md:pt-24">
          <h1 className="max-w-[12ch] text-[clamp(3.2rem,8vw,8rem)] font-normal leading-[.95] tracking-tight">
            A workspace for agency operations.
          </h1>
          <div className="max-w-md space-y-6">
            <p className="text-base leading-relaxed sm:text-lg">Manage client engagements, project delivery, and billing in one place. Built for independent marketing, design, and web agencies.</p>
            <Button asChild><Link href={destination}>{action}<ArrowUpRight size={16} aria-hidden /></Link></Button>
          </div>
        </section>
        <section id="product" className="grid gap-7 border-b py-12 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:py-16">
          <h2 className="text-4xl font-normal">Agency workflow</h2>
          <div className="grid gap-x-8 sm:grid-cols-2">
            {areas.map(({ title, summary, Icon }) => (
              <div className="flex gap-4 border-b py-5 last:border-b-0 sm:[&:nth-last-child(2)]:border-b-0" key={title}>
                <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
                <div className="space-y-1">
                  <h3 className="font-medium">{title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{summary}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
        <section className="grid gap-4 border-b py-12 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <h2 className="text-3xl font-normal">About ZOS</h2>
          <p className="max-w-xl text-base leading-relaxed text-muted-foreground">Zocav Studios built ZOS for its own agency operations and adapted it for small teams managing client work.</p>
        </section>
      </main>
      <footer className="flex flex-wrap items-center justify-between gap-3 py-6 text-sm text-muted-foreground">
        <span>ZOS by Zocav Studios</span>
        <Link href="/login" className="underline-offset-4 hover:underline">Sign in</Link>
      </footer>
    </div>
  )
}
