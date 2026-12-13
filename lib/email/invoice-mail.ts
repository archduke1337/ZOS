import { escapeHtml } from "./templates"
import { formatCurrency } from "@/lib/finance/money"
import { paymentMethodLabel } from "@/lib/ui/status"

export interface InvoiceEmailItem {
  description: string
  quantity: number
  unitPrice: number
  amount?: number | null
}

function formatMoney(amount: number | null | undefined) {
  const value = typeof amount === "number" && Number.isFinite(amount) ? amount : 0
  return formatCurrency(value)
}

function formatQuantity(quantity: number | null | undefined) {
  const value = typeof quantity === "number" && Number.isFinite(quantity) ? quantity : 0
  return value.toLocaleString("en-IN", { maximumFractionDigits: 2 })
}

function formatDateLabel(value: string | null | undefined) {
  if (!value) return "—"
  const trimmed = value.trim()
  const date = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? new Date(`${trimmed}T12:00:00`) : new Date(trimmed)
  if (Number.isNaN(date.getTime())) return trimmed.slice(0, 10) || "—"
  return date.toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" })
}

function humanizeStatus(status: string) {
  const known: Record<string, string> = {
    draft: "Draft",
    sent: "Sent",
    paid: "Paid",
    partially_paid: "Partially paid",
    overdue: "Overdue",
    cancelled: "Cancelled",
    canceled: "Cancelled",
  }
  return known[status] ?? status.replace(/_/g, " ").replace(/\b\w/g, char => char.toUpperCase())
}

function paymentMethodLabelOrDash(method: string | null | undefined) {
  return method ? paymentMethodLabel(method) : "—"
}

export function buildInvoiceEmail(input: {
  invoiceNumber: string
  clientName: string
  items: InvoiceEmailItem[]
  subtotal: number
  taxRate?: number | null
  taxAmount?: number | null
  cgstAmount?: number | null
  sgstAmount?: number | null
  igstAmount?: number | null
  discount?: number | null
  total: number
  paid: number
  balance: number
  dueDate?: string | null
  issueDate?: string | null
  paymentLinkUrl?: string | null
  agencyName?: string | null
}) {
  const agencyName = input.agencyName?.trim() || "us"
  const paymentLinkUrl = input.paymentLinkUrl?.trim() || null
  const subject = `Invoice ${input.invoiceNumber} from ${agencyName}`
  const hasTax = (typeof input.taxAmount === "number" && input.taxAmount !== 0) || (typeof input.taxRate === "number" && input.taxRate > 0)
  const hasDiscount = typeof input.discount === "number" && input.discount !== 0
  const itemRows = input.items.map(item => {
    const amount = typeof item.amount === "number" && Number.isFinite(item.amount) ? item.amount : item.quantity * item.unitPrice
    return { description: item.description, quantity: item.quantity, unitPrice: item.unitPrice, amount }
  })

  const totalRows: Array<{ label: string; value: string; strong?: boolean }> = [
    { label: "Subtotal", value: formatMoney(input.subtotal) },
  ]
  if (hasTax) {
    const cgst = typeof input.cgstAmount === "number" ? input.cgstAmount : 0
    const sgst = typeof input.sgstAmount === "number" ? input.sgstAmount : 0
    const igst = typeof input.igstAmount === "number" ? input.igstAmount : 0
    const rate = typeof input.taxRate === "number" && input.taxRate > 0 ? input.taxRate : null
    if (cgst > 0 || sgst > 0) {
      totalRows.push({ label: rate ? `CGST (${rate / 2}%)` : "CGST", value: formatMoney(cgst) })
      totalRows.push({ label: rate ? `SGST (${rate / 2}%)` : "SGST", value: formatMoney(sgst) })
    } else if (igst > 0) {
      totalRows.push({ label: rate ? `IGST (${rate}%)` : "IGST", value: formatMoney(igst) })
    } else {
      totalRows.push({ label: rate ? `Tax (${rate}%)` : "Tax", value: formatMoney(input.taxAmount ?? 0) })
    }
  }
  if (hasDiscount) {
    totalRows.push({ label: "Discount", value: `-${formatMoney(input.discount ?? 0)}` })
  }
  totalRows.push(
    { label: "Total", value: formatMoney(input.total), strong: true },
    { label: "Paid so far", value: formatMoney(input.paid) },
    { label: "Balance due", value: formatMoney(input.balance), strong: true },
  )

  const issuedSentence = agencyName === "us"
    ? `We have issued invoice ${input.invoiceNumber} for ${formatMoney(input.total)}.`
    : `${agencyName} has issued invoice ${input.invoiceNumber} for ${formatMoney(input.total)}.`
  const textLines = [
    `Hello ${input.clientName},`,
    "",
    issuedSentence,
    "",
    ...(input.issueDate ? [`Issue date: ${formatDateLabel(input.issueDate)}`] : []),
    ...(input.dueDate ? [`Due date: ${formatDateLabel(input.dueDate)}`] : []),
    "",
    "Items:",
    ...(itemRows.length > 0
      ? itemRows.map(item => `- ${item.description}: ${formatQuantity(item.quantity)} × ${formatMoney(item.unitPrice)} = ${formatMoney(item.amount)}`)
      : ["- No line items"]),
    "",
    ...totalRows.map(row => `${row.label}: ${row.value}`),
    ...(paymentLinkUrl
      ? ["", `Pay online: ${paymentLinkUrl}`]
      : []),
    "",
    "Thank you.",
  ]
  const text = textLines.join("\n")

  const itemHtmlRows = itemRows.length > 0
    ? itemRows.map(item => `<tr><td style="padding:8px 0;border-bottom:1px solid #eee">${escapeHtml(item.description)}</td><td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right">${escapeHtml(formatQuantity(item.quantity))}</td><td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right">${escapeHtml(formatMoney(item.unitPrice))}</td><td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right">${escapeHtml(formatMoney(item.amount))}</td></tr>`).join("")
    : `<tr><td colspan="4" style="padding:8px 0;color:#666">No line items</td></tr>`
  const totalHtmlRows = totalRows.map(row => row.strong
    ? `<tr><td style="padding:6px 0;font-weight:600">${escapeHtml(row.label)}</td><td style="padding:6px 0;text-align:right;font-weight:600">${escapeHtml(row.value)}</td></tr>`
    : `<tr><td style="padding:6px 0;color:#555">${escapeHtml(row.label)}</td><td style="padding:6px 0;text-align:right">${escapeHtml(row.value)}</td></tr>`).join("")
  const metaHtml = [
    input.issueDate ? `<p style="color:#666;font-size:14px;margin:4px 0">Issue date: ${escapeHtml(formatDateLabel(input.issueDate))}</p>` : "",
    input.dueDate ? `<p style="color:#666;font-size:14px;margin:4px 0">Due date: ${escapeHtml(formatDateLabel(input.dueDate))}</p>` : "",
  ].join("")
  const paymentLinkHtml = paymentLinkUrl
    ? `<p style="margin-top:20px"><a href="${escapeHtml(paymentLinkUrl)}" style="display:inline-block;padding:10px 18px;background:#111;color:#fff;border-radius:6px;text-decoration:none">Pay online</a></p><p style="color:#666;font-size:14px">Or paste this link into your browser:<br><span style="word-break:break-all">${escapeHtml(paymentLinkUrl)}</span></p>`
    : ""

  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;line-height:1.6;max-width:640px">
  <p>Hello ${escapeHtml(input.clientName)},</p>
  <p>${escapeHtml(agencyName === "us" ? "We have" : `${agencyName} has`)} issued invoice <strong>${escapeHtml(input.invoiceNumber)}</strong> for <strong>${escapeHtml(formatMoney(input.total))}</strong>.</p>
  ${metaHtml}
  <table style="width:100%;border-collapse:collapse;margin-top:16px">
    <thead><tr><th style="text-align:left;padding:8px 0;border-bottom:2px solid #111">Description</th><th style="text-align:right;padding:8px 0;border-bottom:2px solid #111">Qty</th><th style="text-align:right;padding:8px 0;border-bottom:2px solid #111">Unit price</th><th style="text-align:right;padding:8px 0;border-bottom:2px solid #111">Amount</th></tr></thead>
    <tbody>${itemHtmlRows}</tbody>
  </table>
  <table style="width:100%;border-collapse:collapse;margin-top:12px;max-width:320px;margin-left:auto">${totalHtmlRows}</table>
  ${paymentLinkHtml}
  <p style="color:#666;font-size:14px;margin-top:20px">Thank you.</p>
</div>`

  return { subject, html, text }
}

export function buildPaymentReceiptEmail(input: {
  invoiceNumber: string
  clientName: string
  amount: number
  tdsAmount?: number | null
  paymentDate?: string | null
  paymentMethod?: string | null
  reference?: string | null
  balanceAfter: number
  statusLabel?: string | null
}) {
  const subject = `Payment received — ${input.invoiceNumber} (${formatMoney(input.amount)})`
  const hasTds = typeof input.tdsAmount === "number" && Number.isFinite(input.tdsAmount) && input.tdsAmount > 0
  const statusLabel = input.statusLabel?.trim()
    ? humanizeStatus(input.statusLabel.trim())
    : input.balanceAfter <= 0 ? "Paid in full" : "Partially paid"
  const reference = input.reference?.trim() || null

  const detailRows: Array<{ label: string; value: string }> = [
    { label: "Amount received", value: formatMoney(input.amount) },
    ...(hasTds ? [
      { label: "TDS deducted", value: formatMoney(input.tdsAmount ?? 0) },
      { label: "Total credited against invoice", value: formatMoney(input.amount + (input.tdsAmount ?? 0)) },
    ] : []),
    { label: "Balance after this payment", value: formatMoney(input.balanceAfter) },
    { label: "Status", value: statusLabel },
  ]

  const text = [
    `Hello ${input.clientName},`,
    "",
    `Thank you — we received ${formatMoney(input.amount)} against invoice ${input.invoiceNumber}.`,
    "",
    ...detailRows.map(row => `${row.label}: ${row.value}`),
    ...(input.paymentDate ? [`Payment date: ${formatDateLabel(input.paymentDate)}`] : []),
    ...(input.paymentMethod ? [`Payment method: ${paymentMethodLabelOrDash(input.paymentMethod)}`] : []),
    ...(reference ? [`Reference: ${reference}`] : []),
    "",
    "Thank you.",
  ].join("\n")

  const detailHtmlRows = detailRows.map(row => `<tr><td style="padding:6px 0;color:#555">${escapeHtml(row.label)}</td><td style="padding:6px 0;text-align:right">${escapeHtml(row.value)}</td></tr>`).join("")
  const metaHtml = [
    input.paymentDate ? `<p style="color:#666;font-size:14px;margin:4px 0">Payment date: ${escapeHtml(formatDateLabel(input.paymentDate))}</p>` : "",
    input.paymentMethod ? `<p style="color:#666;font-size:14px;margin:4px 0">Payment method: ${escapeHtml(paymentMethodLabelOrDash(input.paymentMethod))}</p>` : "",
    reference ? `<p style="color:#666;font-size:14px;margin:4px 0">Reference: ${escapeHtml(reference)}</p>` : "",
  ].join("")

  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;line-height:1.6;max-width:520px">
  <p>Hello ${escapeHtml(input.clientName)},</p>
  <p>Thank you — we received <strong>${escapeHtml(formatMoney(input.amount))}</strong> against invoice <strong>${escapeHtml(input.invoiceNumber)}</strong>.</p>
  ${metaHtml}
  <table style="width:100%;border-collapse:collapse;margin-top:16px;max-width:360px">${detailHtmlRows}</table>
  <p style="color:#666;font-size:14px;margin-top:20px">Thank you.</p>
</div>`

  return { subject, html, text }
}

export function buildInvoiceReminderEmail(input: {
  invoiceNumber: string
  clientName: string
  amountDue: number
  total?: number | null
  paid?: number | null
  dueDate?: string | null
  daysOverdue: number
  agencyName?: string | null
  paymentLinkUrl?: string | null
}) {
  const paymentLinkUrl = input.paymentLinkUrl?.trim() || null
  const dueToday = input.daysOverdue === 0
  const subject = dueToday
    ? `Invoice ${input.invoiceNumber} is due today — ${formatMoney(input.amountDue)} outstanding`
    : `Invoice ${input.invoiceNumber} is ${input.daysOverdue} day${input.daysOverdue === 1 ? "" : "s"} overdue — ${formatMoney(input.amountDue)} outstanding`
  const opening = dueToday
    ? `This is a reminder that invoice ${input.invoiceNumber} for ${formatMoney(input.amountDue)} is due today.`
    : `This is a reminder that invoice ${input.invoiceNumber} for ${formatMoney(input.amountDue)} is ${input.daysOverdue} day${input.daysOverdue === 1 ? "" : "s"} overdue.`
  const detailRows: Array<{ label: string; value: string }> = [
    { label: "Amount due", value: formatMoney(input.amountDue) },
    ...(typeof input.total === "number" ? [{ label: "Invoice total", value: formatMoney(input.total) }] : []),
    ...(typeof input.paid === "number" && input.paid > 0 ? [{ label: "Paid so far", value: formatMoney(input.paid) }] : []),
    ...(input.dueDate ? [{ label: "Due date", value: formatDateLabel(input.dueDate) }] : []),
  ]

  const text = [
    `Hello ${input.clientName},`,
    "",
    opening,
    "",
    ...detailRows.map(row => `${row.label}: ${row.value}`),
    ...(paymentLinkUrl ? ["", `Pay online: ${paymentLinkUrl}`] : []),
    "",
    "If you have already paid, please ignore this reminder. Thank you.",
  ].join("\n")

  const detailHtmlRows = detailRows.map(row => `<tr><td style="padding:6px 0;color:#555">${escapeHtml(row.label)}</td><td style="padding:6px 0;text-align:right">${escapeHtml(row.value)}</td></tr>`).join("")

  const paymentLinkHtml = paymentLinkUrl
    ? `<p style="margin-top:20px"><a href="${escapeHtml(paymentLinkUrl)}" style="display:inline-block;padding:10px 18px;background:#111;color:#fff;border-radius:6px;text-decoration:none">Pay online</a></p><p style="color:#666;font-size:14px">Or paste this link into your browser:<br><span style="word-break:break-all">${escapeHtml(paymentLinkUrl)}</span></p>`
    : ""

  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;line-height:1.6;max-width:520px">
  <p>Hello ${escapeHtml(input.clientName)},</p>
  <p>${escapeHtml(opening)}</p>
  <table style="width:100%;border-collapse:collapse;margin-top:16px;max-width:360px">${detailHtmlRows}</table>
  ${paymentLinkHtml}
  <p style="color:#666;font-size:14px;margin-top:20px">If you have already paid, please ignore this reminder. Thank you.</p>
</div>`

  return { subject, html, text }
}

export function buildDailyDigestEmail(input: {
  date?: string | null
  collectedToday: number
  collectedCount?: number | null
  overdueCount: number
  overdueAmount: number
  dueTodayCount: number
  dueTodayAmount?: number | null
}) {
  const dateLabel = input.date ? formatDateLabel(input.date) : formatDateLabel(new Date().toISOString())
  const subject = `Daily digest — ${dateLabel}: ${formatMoney(input.collectedToday)} collected, ${input.overdueCount} overdue`
  const detailRows: Array<{ label: string; value: string }> = [
    ...(typeof input.collectedCount === "number" && input.collectedCount > 0
      ? [{ label: "Collected today", value: `${formatMoney(input.collectedToday)} (${input.collectedCount} payment${input.collectedCount === 1 ? "" : "s"})` }]
      : [{ label: "Collected today", value: formatMoney(input.collectedToday) }]),
    { label: "Overdue invoices", value: `${input.overdueCount} (${formatMoney(input.overdueAmount)} outstanding)` },
    ...(typeof input.dueTodayAmount === "number"
      ? [{ label: "Due today", value: `${input.dueTodayCount} (${formatMoney(input.dueTodayAmount)} outstanding)` }]
      : [{ label: "Due today", value: String(input.dueTodayCount) }]),
  ]

  const text = [
    `Daily digest for ${dateLabel}.`,
    "",
    ...detailRows.map(row => `${row.label}: ${row.value}`),
  ].join("\n")

  const detailHtmlRows = detailRows.map(row => `<tr><td style="padding:6px 0;color:#555">${escapeHtml(row.label)}</td><td style="padding:6px 0;text-align:right">${escapeHtml(row.value)}</td></tr>`).join("")

  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;line-height:1.6;max-width:520px">
  <p>Daily digest for <strong>${escapeHtml(dateLabel)}</strong>.</p>
  <table style="width:100%;border-collapse:collapse;margin-top:16px;max-width:420px">${detailHtmlRows}</table>
</div>`

  return { subject, html, text }
}
