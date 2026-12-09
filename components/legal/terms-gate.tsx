"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { acceptMyTerms } from "@/lib/appwrite/data-actions"
import { signOut } from "@/lib/appwrite/auth-actions"
import { PRIVACY_VERSION, TERMS_SECTIONS, TERMS_VERSION } from "@/lib/legal/content"
import { actionErrorMessage } from "@/lib/ui/action-error"
import { useToast } from "@/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"

export function TermsGate() {
  const router = useRouter()
  const { toast } = useToast()
  const [isPending, startTransition] = useTransition()

  function accept() {
    startTransition(async () => {
      try {
        await acceptMyTerms()
      } catch (error) {
        toast({
          title: "Could not accept the terms",
          description: actionErrorMessage(error, "Please try again in a moment."),
          variant: "destructive",
        })
        return
      }
      router.refresh()
    })
  }

  return (
    <main className="flex min-h-svh items-center justify-center px-4 py-10">
      <Card className="w-full max-w-2xl border bg-card">
        <CardHeader className="space-y-2">
          <h1 className="text-3xl font-normal">Review and accept our terms</h1>
          <p className="text-sm text-muted-foreground">
            Before using the client portal, please review and accept Terms of Service version {TERMS_VERSION} and Privacy Policy version {PRIVACY_VERSION}.
          </p>
        </CardHeader>
        <CardContent className="space-y-6">
          <ul className="list-disc space-y-2 ps-5 text-sm leading-relaxed">
            {TERMS_SECTIONS.map(section => (
              <li key={section.heading}>{section.heading}</li>
            ))}
          </ul>
          <p className="text-sm leading-relaxed">
            Read the full{" "}
            <a href="/terms" target="_blank" rel="noreferrer" className="text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:rounded-sm">Terms of Service</a>
            {" "}and{" "}
            <a href="/privacy" target="_blank" rel="noreferrer" className="text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:rounded-sm">Privacy Policy</a>.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={accept} disabled={isPending} className="w-full sm:w-auto">
              {isPending ? "Accepting..." : "Accept and continue"}
            </Button>
            {/* Wrong-account escape: nobody should have to accept another
                person's client terms just to leave this screen. */}
            <form action={signOut}>
              <Button type="submit" variant="ghost">Sign out</Button>
            </form>
          </div>
        </CardContent>
      </Card>
    </main>
  )
}
