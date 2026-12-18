import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Card, Flash, PageTitle, btnOutlineCls } from "@/components/admin/ui";
import { getOverview } from "@/server/admin/appointments";
import { requireAppointmentAccess } from "@/server/auth/session";
import { addDays, dateInTz } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const staff = await requireAppointmentAccess();
  const { denied } = await searchParams;
  const o = await getOverview(staff);
  const today = dateInTz(new Date());
  const tiles = [
    { label: "Total appointments", v: o.total, href: "/admin/appointments" },
    { label: "Today", v: o.today, href: `/admin/appointments?date=${today}` },
    { label: "Pending", v: o.pending, href: "/admin/appointments?status=pending" },
    { label: "Confirmed", v: o.confirmed, href: "/admin/appointments?status=confirmed" },
    { label: "Completed", v: o.completed, href: "/admin/appointments?status=completed" },
    { label: "Cancelled", v: o.cancelled, href: "/admin/appointments?status=cancelled" },
    { label: "Upcoming", v: o.upcoming, href: "/admin/calendar" },
    { label: "No-shows", v: o.noShow, href: "/admin/appointments?status=no_show" },
  ];
  const max = Math.max(1, ...o.perDay.map((d) => d.n));
  const statusBars = [["Pending", o.pending, "bg-amber-400"], ["Confirmed", o.confirmed, "bg-brand-500"], ["Completed", o.completed, "bg-green-600"], ["Cancelled", o.cancelled, "bg-red-500"], ["No-show", o.noShow, "bg-slate-500"]] as const;
  const totalStatus = Math.max(1, o.total);

  return (
    <>
      <PageTitle title="Overview">
        {staff.role !== "dentist" && <Link className={btnOutlineCls} href="/admin/patients/new">Register patient</Link>}
      </PageTitle>
      {denied && <Flash err="You do not have access to that area." />}
      {o.requests > 0 && (
        <Link href="/admin/appointments?requests=1" className="mb-5 flex items-center gap-3 rounded-2xl bg-amber-50 p-4 font-medium text-amber-900">
          <AlertTriangle aria-hidden className="size-5" />{o.requests} patient request{o.requests > 1 ? "s" : ""} (cancel / reschedule) waiting for action
        </Link>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="glass rounded-3xl p-4 transition-shadow hover:shadow-lift">
            <p className="text-3xl font-bold text-brand-700">{t.v}</p><p className="text-sm text-navy-700">{t.label}</p>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="font-semibold">Active appointments, next 14 days</h2>
          <figure className="mt-4">
            <div role="img" aria-label={`Bar chart of active appointments per day. ${o.perDay.map((d) => `${d.date}: ${d.n}`).join(", ")}`} className="flex h-40 items-end gap-1.5">
              {o.perDay.map((d) => (
                <div key={d.date} className="flex h-full flex-1 flex-col justify-end">
                  <div className="text-center text-xs text-navy-700">{d.n || ""}</div>
                  <div className="rounded-t-md bg-brand-500" style={{ height: `${(d.n / max) * 100}%`, minHeight: d.n ? 4 : 0 }} />
                </div>
              ))}
            </div>
            <div aria-hidden className="mt-1 flex gap-1.5 text-[10px] text-navy-700">
              {o.perDay.map((d) => <span key={d.date} className="flex-1 text-center">{d.date.slice(8)}</span>)}
            </div>
            <figcaption className="mt-2 text-xs text-navy-700">Day of month, {addDays(today, 0).slice(0, 7)} onwards</figcaption>
          </figure>
        </Card>
        <Card>
          <h2 className="font-semibold">By status</h2>
          <ul className="mt-4 space-y-3">
            {statusBars.map(([l, n, c]) => (
              <li key={l}>
                <div className="flex justify-between text-sm"><span>{l}</span><span className="font-semibold">{n}</span></div>
                <div className="mt-1 h-2 rounded-full bg-navy-900/10"><div className={`h-2 rounded-full ${c}`} style={{ width: `${(n / totalStatus) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
