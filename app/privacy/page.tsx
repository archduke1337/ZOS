import type { Metadata } from "next"
import { PRIVACY_SECTIONS, PRIVACY_VERSION, TERMS_VERSION, replaceAgency } from "@/lib/legal/content"

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How personal data is collected, used, shared and retained.",
}

export default function PrivacyPage() {
  const agency = process.env.ZOS_WORKSPACE_NAME || "Zocav"
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-12">
      <header className="space-y-3 border-b pb-8">
        <h1 className="text-4xl font-normal">Privacy Policy</h1>
        <p className="text-muted-foreground">Version {PRIVACY_VERSION} · {agency}</p>
        <p className="leading-relaxed">
          This policy explains how {agency} handles personal data when you use our services and client portal, alongside our{" "}
          <a href="/terms" className="text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:rounded-sm">Terms of Service</a> (version {TERMS_VERSION}).
        </p>
      </header>
      <div className="space-y-10 py-8">
        {PRIVACY_SECTIONS.map(section => (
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
