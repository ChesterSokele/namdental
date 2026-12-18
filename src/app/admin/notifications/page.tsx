import { Card, Flash, PageTitle, btnOutlineCls } from "@/components/admin/ui";
import { cn } from "@/lib/utils";
import { requirePermission } from "@/server/auth/session";
import { defaultChannels } from "@/server/notifications/channels";
import { query } from "@/server/db/pool";
import { formatDateTime } from "@/lib/time";
import { retryNotificationAction } from "../actions";

export const metadata = { title: "Notifications" };

const style: Record<string, string> = {
  queued: "bg-amber-100 text-amber-900", sent: "bg-green-100 text-success", failed: "bg-red-100 text-danger", skipped: "bg-slate-200 text-slate-800",
};

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  await requirePermission("settings:manage");
  const sp = await searchParams;
  const counts = (await query<{ status: string; n: number }>("SELECT status, count(*)::int n FROM notifications GROUP BY status")).rows;
  const by = Object.fromEntries(counts.map((c) => [c.status, c.n]));
  const rows = (await query<{ id: string; created_at: Date; template: string; channel: string; status: string; attempts: number; error: string | null; reference: string | null }>(
    "SELECT n.id, n.created_at, n.template, n.channel, n.status, n.attempts, n.error, a.reference FROM notifications n LEFT JOIN appointments a ON a.id = n.appointment_id ORDER BY n.created_at DESC LIMIT 100")).rows;
  const ch = defaultChannels();

  return (
    <>
      <PageTitle title="Notifications" />
      <Flash ok={sp.ok} err={sp.err} />
      <Card className="mb-5">
        <h2 className="mb-2 font-semibold">Providers</h2>
        <ul className="space-y-1 text-sm">
          <li>Email (Resend): <strong className={ch.email.isConfigured() ? "text-success" : "text-danger"}>{ch.email.isConfigured() ? "configured" : "not configured — messages stay queued"}</strong></li>
          <li>WhatsApp: <strong className="text-navy-700">{ch.whatsapp.isConfigured() ? "enabled" : "not enabled (planned)"}</strong></li>
        </ul>
        <p className="mt-3 flex flex-wrap gap-4 text-sm">{["queued", "sent", "failed", "skipped"].map((s) => <span key={s}><span className={cn("mr-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold", style[s])}>{s}</span>{by[s] ?? 0}</span>)}</p>
      </Card>
      {rows.length === 0 ? <Card><p className="text-navy-700">No notifications yet.</p></Card> : (
        <div className="glass overflow-x-auto rounded-3xl"><table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-navy-900/10 text-navy-700"><tr><th className="p-3">Created</th><th className="p-3">Message</th><th className="p-3">Booking</th><th className="p-3">Status</th><th className="p-3">Detail</th><th className="p-3"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} className="border-b border-navy-900/5 align-top last:border-0">
              <td className="p-3 whitespace-nowrap">{formatDateTime(r.created_at)}</td>
              <td className="p-3">{r.template.replaceAll("_", " ")}<br /><span className="text-xs text-navy-700">{r.channel}</span></td>
              <td className="p-3 font-mono text-xs">{r.reference ?? "—"}</td>
              <td className="p-3"><span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", style[r.status])}>{r.status}</span><span className="ml-2 text-xs text-navy-700">{r.attempts} attempt{r.attempts === 1 ? "" : "s"}</span></td>
              <td className="max-w-xs p-3 text-xs text-navy-700">{r.error ?? ""}</td>
              <td className="p-3">{r.status === "failed" && <form action={retryNotificationAction}><input type="hidden" name="id" value={r.id} /><button className={btnOutlineCls}>Retry</button></form>}</td>
            </tr>))}</tbody>
        </table></div>
      )}
    </>
  );
}
