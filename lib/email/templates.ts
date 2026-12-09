import "server-only"

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] as string)
}

export function inviteEmail(input: {
  link: string
  kind: "staff" | "client"
  invitedBy: string
  workspace: string
  clientName?: string
}) {
  const role = input.kind === "staff" ? `staff member of ${input.workspace}` : `contact on ${input.clientName ?? "a client account"}`
  const subject = `${input.invitedBy} invited you to ${input.workspace}`
  const text = [
    `${input.invitedBy} invited you to join ${input.workspace} as a ${role}.`,
    "",
    `Accept the invitation: ${input.link}`,
    "",
    "The link works once and expires in seven days.",
  ].join("\n")
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;line-height:1.6;max-width:520px">
  <p>${escapeHtml(input.invitedBy)} invited you to join <strong>${escapeHtml(input.workspace)}</strong> as a ${escapeHtml(role)}.</p>
  <p><a href="${escapeHtml(input.link)}" style="display:inline-block;padding:10px 18px;background:#111;color:#fff;border-radius:6px;text-decoration:none">Accept invitation</a></p>
  <p style="color:#666;font-size:14px">Or paste this link into your browser:<br><span style="word-break:break-all">${escapeHtml(input.link)}</span></p>
  <p style="color:#666;font-size:14px">The link works once and expires in seven days.</p>
</div>`
  return { subject, text, html }
}
