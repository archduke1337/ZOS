"use client"

import Link from "next/link"
import { CheckCircle2, Circle, ArrowRight } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

export type FirstRunCounts = {
  clients: number
  projects: number
  tasks: number
  invoices: number
  staff: number
  portalClients: number
}

const steps = [
  {
    key: "clients",
    href: "/clients",
    title: "Add a client",
    detail: "A client record is the anchor for projects, invoices, and portal access.",
    done: (c: FirstRunCounts) => c.clients > 0,
  },
  {
    key: "projects",
    href: "/projects",
    title: "Create a project",
    detail: "Projects carry tasks, budgets, and the delivery timeline your reports read.",
    done: (c: FirstRunCounts) => c.projects > 0,
  },
  {
    key: "tasks",
    href: "/tasks",
    title: "Add and assign a task",
    detail: "Assignees come from staff access, so the workload view fills in too.",
    done: (c: FirstRunCounts) => c.tasks > 0,
  },
  {
    key: "staff",
    href: "/team",
    title: "Invite your team",
    detail: "Each person needs an invitation before they can sign in and be assigned work.",
    done: (c: FirstRunCounts) => c.staff > 1,
  },
  {
    key: "portal",
    href: "/clients",
    title: "Give a client portal access",
    detail: "Open a client and invite them: they see their own projects and invoices, nothing else.",
    done: (c: FirstRunCounts) => c.portalClients > 0,
  },
  {
    key: "invoices",
    href: "/invoices",
    title: "Send a first invoice",
    detail: "Add line items, then mark it sent so it appears in the client's portal.",
    done: (c: FirstRunCounts) => c.invoices > 0,
  },
] as const

export function FirstRunChecklist({ counts }: { counts: FirstRunCounts }) {
  const done = steps.filter(step => step.done(counts)).length
  const nextStep = steps.find(step => !step.done(counts))

  return (
    <Card>
      <CardHeader>
        <CardTitle>Set up your workspace</CardTitle>
        <CardDescription>
          {done} of {steps.length} steps done. Each one unlocks the next screen.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-1">
        {steps.map((step, index) => {
          const complete = step.done(counts)
          const isNext = nextStep?.key === step.key
          return (
            <div
              key={step.key}
              className={`flex items-start gap-3 rounded-lg p-3 ${isNext ? "bg-primary/5 ring-1 ring-primary/20" : ""}`}
            >
              {complete ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
              ) : (
                <Circle className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-medium ${complete ? "text-muted-foreground line-through" : ""}`}>
                  <span className="sr-only">Step {index + 1}: </span>
                  {step.title}
                  {complete && <span className="sr-only"> (done)</span>}
                </p>
                {!complete && <p className="mt-0.5 text-sm text-muted-foreground">{step.detail}</p>}
              </div>
              {!complete && (
                <Button asChild size="sm" variant={isNext ? "default" : "ghost"} className="shrink-0">
                  <Link href={step.href}>
                    {isNext ? "Start" : "Open"}
                    <ArrowRight className="ml-1 h-3.5 w-3.5" />
                  </Link>
                </Button>
              )}
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}
