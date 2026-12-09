import { runRemindersCron } from "@/lib/cron/reminders"

/**
 * Vercel Cron entry point (second sanctioned API route, see AGENTS.md):
 * scheduled jobs cannot be server actions. Vercel sends
 * `Authorization: Bearer $CRON_SECRET` automatically when the env var is
 * set; that secret is the only authentication, and an unset secret fails
 * closed with 503 instead of running unauthenticated.
 */
export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret) {
    return Response.json({ error: "Cron is not configured." }, { status: 503 })
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized." }, { status: 401 })
  }

  try {
    const summary = await runRemindersCron()
    return Response.json({ ok: true, ...summary })
  } catch (error) {
    console.error("[cron] reminders run failed", error)
    return Response.json({ error: "Processing failed." }, { status: 500 })
  }
}
