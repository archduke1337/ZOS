"use client"

import { useState, useTransition, type FormEvent } from "react"
import useSWR, { mutate as globalMutate } from "swr"
import { getWorkspaceProfile, updateWorkspaceProfile } from "@/lib/appwrite/data-actions"
import type { WorkspaceProfile } from "@/lib/appwrite/types"
import { useToast } from "@/hooks/use-toast"
import { actionErrorMessage, toastActionError } from "@/lib/ui/action-error"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PageHeading } from "@/components/ui/page-heading"
import { Textarea } from "@/components/ui/textarea"
import { ProfileSkeleton } from "@/components/dashboard/loading-skeleton"

type ProfileField = "legalName" | "gstin" | "state" | "address" | "email" | "phone" | "bankName" | "accountName" | "accountNumber" | "ifsc" | "pan"

const PROFILE_FIELDS: ProfileField[] = ["legalName", "gstin", "state", "address", "email", "phone", "bankName", "accountName", "accountNumber", "ifsc", "pan"]

const emptyForm: Record<ProfileField, string> = {
  legalName: "",
  gstin: "",
  state: "",
  address: "",
  email: "",
  phone: "",
  bankName: "",
  accountName: "",
  accountNumber: "",
  ifsc: "",
  pan: "",
}

function profileToForm(profile: WorkspaceProfile): Record<ProfileField, string> {
  return Object.fromEntries(PROFILE_FIELDS.map(field => [field, profile[field] ?? ""])) as Record<ProfileField, string>
}

function TextField({ id, label, value, onChange, placeholder, type, maxLength, hint }: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  type?: string
  maxLength?: number
  hint?: string
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} type={type} maxLength={maxLength} placeholder={placeholder} value={value} onChange={event => onChange(event.target.value)} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function WorkspaceSettingsPage() {
  // No focus revalidation: a background refetch remounts the form by key
  // and would silently destroy unsaved edits when the admin alt-tabs back.
  const { data: profile, isLoading, error } = useSWR<WorkspaceProfile>(["workspace-profile"], () => getWorkspaceProfile(), { revalidateOnFocus: false })

  if (isLoading) return <ProfileSkeleton />

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeading title="Settings" description="Workspace legal, GST and bank details used on invoices." />
        <EmptyState message={actionErrorMessage(error, "Could not load settings. Please try again.")} />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeading title="Settings" description="Workspace legal, GST and bank details. The state here decides the CGST/SGST vs IGST split on new invoices." />
      <ProfileForm key={profile?.$updatedAt ?? "new-profile"} initial={profile ?? null} />
    </div>
  )
}

/**
 * Form state initializes from the loaded profile; the parent remounts this
 * (key by $updatedAt) after save/refetch instead of syncing via an effect.
 */
function ProfileForm({ initial }: { initial: WorkspaceProfile | null }) {
  const { toast } = useToast()
  const [form, setForm] = useState<Record<ProfileField, string>>(() => initial ? profileToForm(initial) : { ...emptyForm })
  const [isPending, startTransition] = useTransition()

  function setField(field: ProfileField, value: string) {
    setForm(current => ({ ...current, [field]: value }))
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    startTransition(async () => {
      try {
        const payload: Record<string, string | null> = {}
        for (const field of PROFILE_FIELDS) {
          const value = form[field].trim()
          payload[field] = value ? (field === "gstin" ? value.toUpperCase() : value) : null
        }
        await updateWorkspaceProfile(payload)
      } catch (saveError) {
        toastActionError(toast, saveError, "Failed to save settings")
        return
      }
      toast({ title: "Settings saved", description: "Workspace profile updated." })
      void globalMutate(["workspace-profile"])
    })
  }

  return (
      <form onSubmit={handleSave} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Business &amp; GST</CardTitle>
            <CardDescription>Legal identity printed on invoices and used for the tax split.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="legalName" label="Legal name" value={form.legalName} onChange={value => setField("legalName", value)} placeholder="e.g. Zocav Studio Pvt Ltd" maxLength={200} />
              <TextField id="gstin" label="GSTIN" value={form.gstin} onChange={value => setField("gstin", value)} placeholder="22AAAAA0000A1Z5" maxLength={15} hint="Up to 15 letters or digits; stored uppercase." />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="state" label="State" value={form.state} onChange={value => setField("state", value)} placeholder="e.g., Maharashtra" maxLength={50} />
              <TextField id="phone" label="Phone" type="tel" value={form.phone} onChange={value => setField("phone", value)} placeholder="+91 ..." maxLength={20} />
            </div>
            <TextField id="email" label="Email" type="email" value={form.email} onChange={value => setField("email", value)} placeholder="billing@company.com" />
            <div className="grid gap-2">
              <Label htmlFor="address">Address</Label>
              <Textarea id="address" name="address" maxLength={500} placeholder="Registered address" value={form.address} onChange={event => setField("address", event.target.value)} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Bank details</CardTitle>
            <CardDescription>Payment instructions shown to clients.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="bankName" label="Bank name" value={form.bankName} onChange={value => setField("bankName", value)} placeholder="e.g. HDFC Bank" maxLength={100} />
              <TextField id="accountName" label="Account name" value={form.accountName} onChange={value => setField("accountName", value)} placeholder="Account holder name" maxLength={100} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="accountNumber" label="Account number" value={form.accountNumber} onChange={value => setField("accountNumber", value)} placeholder="Account number" maxLength={50} />
              <TextField id="ifsc" label="IFSC" value={form.ifsc} onChange={value => setField("ifsc", value)} placeholder="HDFC0001234" maxLength={20} />
            </div>
            <TextField id="pan" label="PAN" value={form.pan} onChange={value => setField("pan", value)} placeholder="ABCDE1234F" maxLength={15} />
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" disabled={isPending}>{isPending ? "Saving..." : "Save settings"}</Button>
        </div>
      </form>
  )
}
