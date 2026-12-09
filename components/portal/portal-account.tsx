"use client"

import { useState } from "react"
import { PageHeading } from "@/components/ui/page-heading"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PasswordChangeForm } from "@/components/auth/password-change-form"
import { DisplayNameForm } from "@/components/auth/display-name-form"
import { getPortalStatement } from "@/lib/appwrite/data-actions"
import { actionErrorMessage } from "@/lib/ui/action-error"

function csvCell(value: string | number) {
  const text = String(value)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, "\"\"")}"` : text
}

export function PortalAccount({ name, email }: { name?: string; email?: string }) {
  const [statementPending, setStatementPending] = useState(false)
  const [statementError, setStatementError] = useState("")

  async function downloadStatement() {
    if (statementPending) return
    setStatementPending(true)
    setStatementError("")
    try {
      const statement = await getPortalStatement()
      const lines = [
        `Statement for,${csvCell(statement.clientName)}`,
        `Generated at,${csvCell(statement.generatedAt)}`,
        "",
        "Invoices",
        "Invoice Number,Date,Total,Currency,Status",
        ...statement.invoices.map(invoice => [
          csvCell(invoice.number),
          csvCell(invoice.date),
          csvCell(invoice.total),
          csvCell(invoice.currency),
          csvCell(invoice.status),
        ].join(",")),
        "",
        "Payments",
        "Date,Amount,TDS Amount,Method,Invoice Number",
        ...statement.payments.map(payment => [
          csvCell(payment.date),
          csvCell(payment.amount),
          csvCell(payment.tdsAmount),
          csvCell(payment.method),
          csvCell(payment.invoiceNumber),
        ].join(",")),
        "",
        "Credit Notes",
        "Date,Amount,Reason,Invoice Number",
        ...(statement.credits ?? []).map(credit => [
          csvCell(credit.date),
          csvCell(credit.amount),
          csvCell(credit.reason),
          csvCell(credit.invoiceNumber),
        ].join(",")),
      ]
      const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = "statement.csv"
      link.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      setStatementError(actionErrorMessage(error, "Could not download your statement. Try again."))
    } finally {
      setStatementPending(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading title="Account" description="Your sign-in details for this portal." />

      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>Display name</CardTitle>
          <CardDescription>{email}</CardDescription>
        </CardHeader>
        <CardContent>
          <DisplayNameForm initialName={name} successTitle="Name updated" />
        </CardContent>
      </Card>

      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>Change password</CardTitle>
          <CardDescription>Use at least 8 characters. You stay signed in after changing it.</CardDescription>
        </CardHeader>
        <CardContent>
          <PasswordChangeForm idPrefix="portal-password" />
        </CardContent>
      </Card>

      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>Statement</CardTitle>
          <CardDescription>Download your invoices and payments as a CSV file.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button type="button" onClick={downloadStatement} disabled={statementPending}>
            {statementPending ? "Preparing…" : "Download statement (CSV)"}
          </Button>
          {statementError && <p role="alert" className="text-sm text-destructive">{statementError}</p>}
        </CardContent>
      </Card>
    </div>
  )
}
