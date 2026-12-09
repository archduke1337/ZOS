"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { FormDialog } from "@/components/ui/form-dialog"

export default function ProbePage() {
  const [open, setOpen] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  return (
    <main style={{ padding: 24 }}>
      <h1>Scroll probe</h1>
      <Button onClick={() => setOpen(true)}>Open tall form</Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Tall form"
        description="This form is taller than the popup"
        submitLabel="Save everything"
        onSubmit={e => { e.preventDefault(); setSubmitted(true); setOpen(false) }}
      >
        {Array.from({ length: 18 }, (_, i) => (
          <div key={i} className="grid gap-2 py-2">
            <Label htmlFor={`f-${i}`}>Field {i + 1}</Label>
            <Input id={`f-${i}`} placeholder={`Field ${i + 1}`} />
          </div>
        ))}
      </FormDialog>
      {submitted && <p data-testid="submitted">submitted</p>}
    </main>
  )
}
