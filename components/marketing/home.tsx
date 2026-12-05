import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { SignupMode } from "@/lib/auth/signup-policy"

const workflows = [
  ["Plan the engagement", "Keep the client brief, services, quotation and project budget together."],
  ["Deliver the work", "Assign tasks, set milestones and track the time your team spends on each project."],
  ["Close the books", "Review invoices and expenses. Give clients a portal to follow projects, quotes and billing."],
]

export function Home({ mode, canCreateOrganization }: { mode: SignupMode; canCreateOrganization: boolean }) {
  return (
    <div className="mx-auto max-w-7xl px-6 sm:px-12">
      <header className="flex items-center justify-between border-b py-5">
        <Link href="/" className="font-serif text-2xl">ZOS</Link>
        <nav aria-label="Main navigation" className="flex items-center gap-6 text-sm">
          <a href="#workflow">Workflow</a>
          <Button asChild variant="outline"><Link href="/login">Sign in</Link></Button>
        </nav>
      </header>
      <main>
        <section className="grid gap-10 border-b py-16 md:grid-cols-[3fr_2fr] md:items-end md:py-28">
          <div>
            <p className="mb-6 text-sm">Agency management by Zocav Studios</p>
            <h1 className="font-serif text-6xl font-normal leading-[.98] tracking-tight sm:text-8xl">From brief<br />to invoice.</h1>
          </div>
          <div className="max-w-sm">
            <p className="mb-6 text-lg leading-relaxed">A shared workspace for growing marketing and web design agencies to manage client work, team schedules and billing.</p>
            {canCreateOrganization ? (
              <Button asChild><Link href="/organizations/new">Create an agency workspace <ArrowUpRight size={16} /></Link></Button>
            ) : (
            <Button asChild><Link href={mode === "closed" ? "/login" : "/signup"}>{mode === "closed" ? "Sign in to your workspace" : mode === "invite" ? "Join with an invite" : "Create an account"} <ArrowUpRight size={16} /></Link></Button>
            )}
          </div>
        </section>
        <section id="workflow" className="grid gap-8 border-b py-12 md:grid-cols-[1fr_2fr]">
          <h2 className="font-serif text-4xl">Agency workflow</h2>
          <dl className="divide-y">{workflows.map(([title, detail]) => (
            <div key={title} className="grid gap-2 py-5 first:pt-0 sm:grid-cols-2">
              <dt className="font-medium">{title}</dt><dd className="text-muted-foreground">{detail}</dd>
            </div>
          ))}</dl>
        </section>
      </main>
      <footer className="max-w-2xl py-10 text-sm text-muted-foreground">Zocav Studios originally built ZOS to run its own agency. Today it brings that workflow to startups and small agency teams.</footer>
    </div>
  )
}
