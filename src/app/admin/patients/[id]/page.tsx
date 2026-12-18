import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, Field, Flash, PageTitle, StatusBadge, areaCls, btnCls, btnOutlineCls, fmtDay, inputCls } from "@/components/admin/ui";
import { getPatientProfile } from "@/server/admin/patients";
import { requirePermission } from "@/server/auth/session";
import { getAvailability } from "@/server/booking/availability";
import { query } from "@/server/db/pool";
import { dateInTz, formatDateTime, formatTime } from "@/lib/time";
import { bookForPatientAction, patientNotesAction } from "../../actions";

export const metadata = { title: "Patient" };

export default async function PatientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string; serviceId?: string; dentistId?: string; date?: string }> }) {
  const staff = await requirePermission("patients:view");
  const { id } = await params;
  const sp = await searchParams;
  const data = await getPatientProfile(staff, id);
  if (!data) notFound();
  const { patient: p, appointments } = data;
  const now = new Date();
  const upcoming = appointments.filter((a) => a.starts_at >= now && ["pending", "confirmed"].includes(a.status)).reverse();
  const history = appointments.filter((a) => !upcoming.includes(a));
  const here = `/admin/patients/${p.id}`;

  const services = (await query<{ id: string; title: string }>("SELECT id, title FROM services WHERE active ORDER BY sort_order, title")).rows;
  const dentists = (await query<{ id: string; full_name: string }>("SELECT id, full_name FROM dentists WHERE bookable ORDER BY full_name")).rows;
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : dateInTz(now);
  const dentistId = sp.dentistId && sp.dentistId !== "any" ? sp.dentistId : "any";
  const times = sp.serviceId && /^[0-9a-f-]{36}$/i.test(sp.serviceId)
    ? [...new Set((await getAvailability({ date, serviceId: sp.serviceId, dentistId: dentistId === "any" ? null : dentistId })).flatMap((x) => x.slots.map((s) => s.toISOString())))].sort()
    : null;

  return (
    <>
      <PageTitle title={p.full_name}><Link className={btnOutlineCls} href="/admin/patients">All patients</Link></PageTitle>
      <Flash ok={sp.ok} err={sp.err} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Item k="Patient ID" v={p.patient_number} /><Item k="Registered" v={fmtDay(p.created_at)} />
            <Item k="Telephone" v={p.phone} /><Item k="Email" v={p.email ?? "—"} />
            <Item k="Preferred contact" v={p.preferred_contact} /><Item k="Source" v={p.source === "web" ? "Online booking" : "Registered by staff"} />
            <Item k="Consent recorded" v={p.consent_at ? fmtDay(p.consent_at) : "Not recorded"} />
          </dl>
        </Card>
        <Card>
          <h2 className="mb-2 font-semibold">Administrative notes</h2>
          <form action={patientNotesAction} className="grid gap-3">
            <input type="hidden" name="id" value={p.id} /><input type="hidden" name="returnTo" value={here} />
            <textarea name="notes" rows={4} maxLength={1000} defaultValue={p.staff_notes ?? ""} aria-label="Administrative notes" className={areaCls} />
            <p className="text-xs text-navy-700">Appointment administration only. Do not record diagnoses or medical details.</p>
            <div><button className={btnCls}>Save notes</button></div>
          </form>
        </Card>

        <Card className="lg:col-span-2">
          <h2 className="mb-3 font-semibold">Book an appointment for this patient</h2>
          <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Service"><select name="serviceId" defaultValue={sp.serviceId ?? ""} required className={inputCls}><option value="" disabled>Choose…</option>{services.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></Field>
            <Field label="Dentist"><select name="dentistId" defaultValue={dentistId} className={inputCls}><option value="any">First available</option>{dentists.map((d) => <option key={d.id} value={d.id}>{d.full_name}</option>)}</select></Field>
            <Field label="Date"><input type="date" name="date" defaultValue={date} className={inputCls} /></Field>
            <div className="flex items-end"><button className={btnOutlineCls}>Show times</button></div>
          </form>
          {times && (times.length === 0 ? <p className="mt-4 text-sm text-navy-700">No free times on {date}.</p> : (
            <div className="mt-4 flex flex-wrap gap-2">{times.map((t) => (
              <form key={t} action={bookForPatientAction}>
                <input type="hidden" name="patientId" value={p.id} /><input type="hidden" name="serviceId" value={sp.serviceId} /><input type="hidden" name="dentistId" value={dentistId} /><input type="hidden" name="startsAt" value={t} /><input type="hidden" name="returnTo" value={here} />
                <button className={btnCls} aria-label={`Book and confirm ${formatTime(new Date(t))} on ${date}`}>{formatTime(new Date(t))}</button>
              </form>))}</div>
          ))}
          <p className="mt-3 text-xs text-navy-700">Bookings made here are confirmed immediately.</p>
        </Card>

        <ApptList title="Upcoming appointments" rows={upcoming} />
        <ApptList title="Appointment history" rows={history} />
      </div>
    </>
  );
}

function Item({ k, v }: { k: string; v: string }) { return <div><dt className="text-sm text-navy-700">{k}</dt><dd className="font-medium">{v}</dd></div>; }
function ApptList({ title, rows }: { title: string; rows: { id: string; reference: string; status: string; starts_at: Date; service_title: string; dentist_name: string }[] }) {
  return (
    <Card>
      <h2 className="mb-3 font-semibold">{title}</h2>
      {rows.length === 0 ? <p className="text-sm text-navy-700">None.</p> : (
        <ul className="space-y-2">{rows.map((a) => (
          <li key={a.id}><Link href={`/admin/appointments/${a.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/80 p-3 hover:bg-brand-50">
            <span><span className="font-semibold">{formatDateTime(a.starts_at)}</span><br /><span className="text-sm text-navy-700">{a.service_title} · {a.dentist_name}</span></span><StatusBadge status={a.status} />
          </Link></li>))}</ul>
      )}
    </Card>
  );
}
