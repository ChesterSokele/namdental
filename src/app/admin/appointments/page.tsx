import Link from "next/link";
import { Card, Flash, PageTitle, Pager, StatusBadge, btnCls, btnOutlineCls, fmtDay, inputCls } from "@/components/admin/ui";
import { listAppointments } from "@/server/admin/appointments";
import { can } from "@/server/auth/permissions";
import { requireAppointmentAccess } from "@/server/auth/session";
import { query } from "@/server/db/pool";
import { formatTime } from "@/lib/time";

export const metadata = { title: "Appointments" };
type SP = { q?: string; date?: string; dentistId?: string; serviceId?: string; status?: string; requests?: string; page?: string; ok?: string; err?: string };

export default async function AppointmentsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const staff = await requireAppointmentAccess();
  const sp = await searchParams;
  const page = Number(sp.page) || 1;
  const { rows, total, pages } = await listAppointments(staff, { q: sp.q, date: sp.date, dentistId: sp.dentistId, serviceId: sp.serviceId, status: sp.status, requests: sp.requests === "1", page });
  const dentists = (await query<{ id: string; full_name: string }>("SELECT id, full_name FROM dentists ORDER BY full_name")).rows;
  const services = (await query<{ id: string; title: string }>("SELECT id, title FROM services ORDER BY sort_order, title")).rows;
  const canSearch = can(staff.role, "appointments:manage_all");
  const params = { q: sp.q, date: sp.date, dentistId: sp.dentistId, serviceId: sp.serviceId, status: sp.status, requests: sp.requests };

  return (
    <>
      <PageTitle title="Appointments">
        <Link className={btnOutlineCls} href="/admin/appointments">List</Link>
        <Link className={btnOutlineCls} href="/admin/calendar">Calendar</Link>
      </PageTitle>
      <Flash ok={sp.ok} err={sp.err} />
      <Card className="mb-5">
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {canSearch && <label className="lg:col-span-2"><span className="mb-1 block text-sm font-semibold">Search</span><input name="q" defaultValue={sp.q} placeholder="Name, phone, reference" className={inputCls} /></label>}
          <label><span className="mb-1 block text-sm font-semibold">Date</span><input type="date" name="date" defaultValue={sp.date} className={inputCls} /></label>
          {canSearch && <label><span className="mb-1 block text-sm font-semibold">Dentist</span><select name="dentistId" defaultValue={sp.dentistId ?? ""} className={inputCls}><option value="">All</option>{dentists.map((d) => <option key={d.id} value={d.id}>{d.full_name}</option>)}</select></label>}
          <label><span className="mb-1 block text-sm font-semibold">Service</span><select name="serviceId" defaultValue={sp.serviceId ?? ""} className={inputCls}><option value="">All</option>{services.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
          <label><span className="mb-1 block text-sm font-semibold">Status</span><select name="status" defaultValue={sp.status ?? ""} className={inputCls}><option value="">All</option>{["pending", "confirmed", "completed", "cancelled", "no_show"].map((s) => <option key={s} value={s}>{s.replace("_", "-")}</option>)}</select></label>
          <label className="flex items-end gap-2 pb-2"><input type="checkbox" name="requests" value="1" defaultChecked={sp.requests === "1"} className="size-5" /><span className="text-sm font-semibold">Patient requests only</span></label>
          <div className="flex items-end gap-2 lg:col-span-2"><button className={btnCls}>Apply filters</button><Link className={btnOutlineCls} href="/admin/appointments">Reset</Link></div>
        </form>
      </Card>

      <p className="mb-3 text-sm text-navy-700">{total} appointment{total === 1 ? "" : "s"}</p>
      {rows.length === 0 ? (
        <Card><p className="text-navy-700">No appointments match these filters.</p></Card>
      ) : (
        <>
          <div className="glass overflow-x-auto rounded-3xl">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-navy-900/10 text-navy-700"><tr><th className="p-3">When</th><th className="p-3">Patient</th><th className="p-3">Service</th><th className="p-3">Dentist</th><th className="p-3">Status</th><th className="p-3"><span className="sr-only">Open</span></th></tr></thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id} className="border-b border-navy-900/5 last:border-0">
                    <td className="p-3 whitespace-nowrap">{fmtDay(a.starts_at)}<br /><span className="text-navy-700">{formatTime(a.starts_at)}–{formatTime(a.ends_at)}</span></td>
                    <td className="p-3">{a.patient_name}{(a.cancel_requested_at || a.reschedule_requested_at) && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">{a.cancel_requested_at ? "cancel requested" : "reschedule requested"}</span>}<br /><span className="font-mono text-xs text-navy-700">{a.reference}</span></td>
                    <td className="p-3">{a.service_title}</td><td className="p-3">{a.dentist_name}</td>
                    <td className="p-3"><StatusBadge status={a.status} /></td>
                    <td className="p-3"><Link className="font-semibold text-brand-700 underline" href={`/admin/appointments/${a.id}`}>Open<span className="sr-only"> {a.reference}</span></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={page} pages={pages} params={params} base="/admin/appointments" />
        </>
      )}
    </>
  );
}
