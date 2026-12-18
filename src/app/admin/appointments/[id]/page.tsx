import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, Flash, PageTitle, StatusBadge, btnCls, btnDangerCls, btnOutlineCls, fmtDay, inputCls } from "@/components/admin/ui";
import { getAppointment } from "@/server/admin/appointments";
import { can } from "@/server/auth/permissions";
import { requireAppointmentAccess } from "@/server/auth/session";
import { getAvailability } from "@/server/booking/availability";
import { query } from "@/server/db/pool";
import { dateInTz, formatDateTime, formatTime } from "@/lib/time";
import { appointmentOpAction, rescheduleAction } from "../../actions";

export const metadata = { title: "Appointment" };

export default async function AppointmentDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string; date?: string }> }) {
  const staff = await requireAppointmentAccess();
  const { id } = await params;
  const sp = await searchParams;
  const a = await getAppointment(staff, id);
  if (!a) notFound();
  const manageAll = can(staff.role, "appointments:manage_all");
  const active = ["pending", "confirmed"].includes(a.status);
  const here = `/admin/appointments/${a.id}`;

  const rDate = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : dateInTz(a.starts_at);
  let times: Date[] = [];
  if (manageAll && active) {
    const svc = (await query<{ service_id: string }>("SELECT service_id FROM appointments WHERE id = $1", [a.id])).rows[0];
    const av = await getAvailability({ date: rDate, serviceId: svc.service_id, dentistId: a.dentist_id, ignoreAppointmentId: a.id });
    times = av.flatMap((x) => x.slots);
  }
  const op = (name: string, label: string, cls = btnCls) => (
    <form action={appointmentOpAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="op" value={name} /><input type="hidden" name="returnTo" value={here} /><button className={cls}>{label}</button></form>
  );

  return (
    <>
      <PageTitle title={`Appointment ${a.reference}`}><Link className={btnOutlineCls} href="/admin/appointments">Back to list</Link></PageTitle>
      <Flash ok={sp.ok} err={sp.err} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="mb-4 flex items-center gap-3"><StatusBadge status={a.status} /></div>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Item k="When" v={formatDateTime(a.starts_at)} /><Item k="Ends" v={formatTime(a.ends_at)} />
            <Item k="Service" v={a.service_title} /><Item k="Dentist" v={a.dentist_name} />
            <Item k="Patient" v={a.patient_name} />
            {manageAll && <><Item k="Telephone" v={a.patient_phone ?? ""} /><Item k="Email" v={a.patient_email ?? "—"} />{a.patient_note && <Item k="Patient note" v={a.patient_note} />}</>}
          </dl>
          {manageAll && <p className="mt-4"><Link className="font-semibold text-brand-700 underline" href={`/admin/patients/${a.patient_id}`}>Open patient profile</Link></p>}
          {(a.cancel_requested_at || a.reschedule_requested_at) && (
            <div className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
              {a.cancel_requested_at && <p><strong>Patient asked to cancel</strong> ({fmtDay(a.cancel_requested_at)}){a.cancel_reason ? `: ${a.cancel_reason}` : ""}</p>}
              {a.reschedule_requested_at && <p><strong>Patient asked to reschedule</strong> ({fmtDay(a.reschedule_requested_at)}): {a.reschedule_note}</p>}
            </div>
          )}
        </Card>

        <Card>
          <h2 className="mb-3 font-semibold">Actions</h2>
          <div className="flex flex-wrap gap-2">
            {manageAll && a.status === "pending" && op("confirm", "Confirm")}
            {manageAll && active && op("cancel", a.status === "pending" ? "Reject / cancel" : "Cancel", btnDangerCls)}
            {a.status === "confirmed" && op("complete", "Mark completed")}
            {a.status === "confirmed" && op("no_show", "Mark no-show", btnOutlineCls)}
            {!active && <p className="text-sm text-navy-700">This appointment is closed; no further actions.</p>}
          </div>
          <p className="mt-3 text-xs text-navy-700">Confirming and cancelling queue a notification for the patient. Delivery is attempted by the email sender (see Notifications).</p>
        </Card>

        {manageAll && active && (
          <Card className="lg:col-span-2">
            <h2 className="mb-3 font-semibold">Reschedule</h2>
            <form method="get" className="mb-4 flex items-end gap-2"><label><span className="mb-1 block text-sm font-semibold">Date</span><input type="date" name="date" defaultValue={rDate} className={inputCls} /></label><button className={btnOutlineCls}>Show times</button></form>
            {times.length === 0 ? <p className="text-sm text-navy-700">No free times for this dentist on {rDate}.</p> : (
              <div className="flex flex-wrap gap-2">
                {times.map((t) => (
                  <form key={t.toISOString()} action={rescheduleAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="startsAt" value={t.toISOString()} /><input type="hidden" name="returnTo" value={here} />
                    <button className={btnOutlineCls} aria-label={`Move to ${formatTime(t)} on ${rDate}`}>{formatTime(t)}</button></form>
                ))}
              </div>
            )}
          </Card>
        )}
      </div>
    </>
  );
}
function Item({ k, v }: { k: string; v: string }) { return <div><dt className="text-sm text-navy-700">{k}</dt><dd className="font-medium">{v}</dd></div>; }
