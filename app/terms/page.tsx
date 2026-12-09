import type { Metadata } from "next"
import { PRIVACY_VERSION, TERMS_SECTIONS, TERMS_VERSION, replaceAgency } from "@/lib/legal/content"

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms governing services, quotations, payments and portal use.",
}

export default function TermsPage() {
  const agency = process.env.ZOS_WORKSPACE_NAME || "Zocav"
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-12">
      <header className="space-y-3 border-b pb-8">
        <h1 className="text-4xl font-normal">Terms of Service</h1>
        <p className="text-muted-foreground">Version {TERMS_VERSION} · {agency}</p>
        <p className="leading-relaxed">
          These terms apply to services provided by {agency} and to your use of the client portal. By accepting a quotation, making a payment or using the portal, you agree to these terms and to our{" "}
          <a href="/privacy" className="text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:rounded-sm">Privacy Policy</a> (version {PRIVACY_VERSION}).
        </p>
      </header>
      <div className="space-y-10 py-8">
        {TERMS_SECTIONS.map(section => (
          <section key={section.heading} className="space-y-3">
            <h2 className="text-xl font-medium">{section.heading}</h2>
            {section.paragraphs.map((paragraph, index) => (
              <p key={index} className="leading-relaxed text-foreground/90">{replaceAgency(paragraph, agency)}</p>
            ))}
          </section>
        ))}
      </div>
    </main>
  )
}
