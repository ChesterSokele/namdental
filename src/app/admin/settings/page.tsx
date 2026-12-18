import Link from "next/link";
import { Card, Field, Flash, PageTitle, areaCls, btnCls, btnDangerCls, btnOutlineCls, inputCls } from "@/components/admin/ui";
import { getAvailability, listDentists, listStaff } from "@/server/admin/staff";
import {
  getBusinessHours, getNotificationPrefs, getRulesSetting, listAllServices, listHolidays, listTimeOff,
} from "@/server/admin/settings";
import { requirePermission } from "@/server/auth/session";
import { cn } from "@/lib/utils";
import { fmtDay } from "@/components/admin/ui";
import {
  addHolidayAction, addTimeOffAction, deleteHolidayAction, deleteTimeOffAction, saveAvailabilityAction, saveDentistAction,
  saveHoursAction, saveNotificationsAction, saveRulesAction, saveServiceAction,
} from "../actions";

export const metadata = { title: "Settings" };
const TABS = [["hours", "Opening hours"], ["services", "Services"], ["dentists", "Dentists"], ["rules", "Booking rules"], ["holidays", "Holidays & time off"], ["notifications", "Notifications"], ["clinic", "Clinic information"]] as const;
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ORDER = [1, 2, 3, 4, 5, 6, 0];

type Win = { weekday: number; opens?: string; closes?: string; starts?: string; ends?: string };
function WeekForm({ prefix, rows }: { prefix: string; rows: Win[] }) {
  return (
    <div className="space-y-2">
      {ORDER.map((wd) => {
        const w = rows.filter((r) => r.weekday === wd);
        return (
          <fieldset key={wd} className="grid items-center gap-2 sm:grid-cols-[110px_1fr_1fr]">
            <legend className="sr-only">{DAYS[wd]}</legend>
            <span aria-hidden className="font-medium">{DAYS[wd]}</span>
            {[0, 1].map((i) => (
              <span key={i} className="flex min-w-0 items-center gap-2">
                <input type="time" name={`${prefix}_${wd}_${i + 1}_open`} defaultValue={(w[i]?.opens ?? w[i]?.starts)?.slice(0, 5)} aria-label={`${DAYS[wd]} window ${i + 1} opens`} className={inputCls} />
                <span aria-hidden>–</span>
                <input type="time" name={`${prefix}_${wd}_${i + 1}_close`} defaultValue={(w[i]?.closes ?? w[i]?.ends)?.slice(0, 5)} aria-label={`${DAYS[wd]} window ${i + 1} closes`} className={inputCls} />
              </span>
            ))}
          </fieldset>
        );
      })}
      <p className="text-xs text-navy-700">Leave a day empty for closed. Use the second window for a break, e.g. 08:00–13:00 and 14:00–17:00.</p>
    </div>
  );
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string; ok?: string; err?: string; dentist?: string }> }) {
  await requirePermission("settings:manage");
  const sp = await searchParams;
  const tab = TABS.some(([t]) => t === sp.tab) ? sp.tab! : "hours";
  const here = `/admin/settings?tab=${tab}`;
  const rt = <input type="hidden" name="returnTo" value={here} />;

  return (
    <>
      <PageTitle title="Settings" />
      <nav aria-label="Settings sections" className="mb-5 flex gap-2 overflow-x-auto pb-1">
        {TABS.map(([t, l]) => <Link key={t} href={`/admin/settings?tab=${t}`} aria-current={t === tab ? "page" : undefined} className={cn(btnOutlineCls, "shrink-0", t === tab && "!border-brand-700 !bg-brand-700 !text-white")}>{l}</Link>)}
      </nav>
      <Flash ok={sp.ok} err={sp.err} />

      {tab === "hours" && (
        <Card className="max-w-3xl"><h2 className="mb-1 font-semibold">Clinic opening hours</h2><p className="mb-4 text-sm text-navy-700">Times are Africa/Windhoek. Dentists are only bookable inside these hours.</p>
          <form action={saveHoursAction} className="grid gap-4">{rt}<WeekForm prefix="h" rows={await getBusinessHours()} /><div><button className={btnCls}>Save opening hours</button></div></form></Card>
      )}

      {tab === "services" && (
        <div className="space-y-4">{(await listAllServices()).map((s) => (
          <Card key={s.id}><form action={saveServiceAction} className="grid gap-3 lg:grid-cols-[1fr_2fr_120px_auto_auto] lg:items-end">
            <input type="hidden" name="id" value={s.id} />{rt}
            <Field label="Title"><input name="title" defaultValue={s.title} required className={inputCls} /></Field>
            <Field label="Short description"><input name="summary" defaultValue={s.summary} className={inputCls} /></Field>
            <Field label="Minutes"><input name="duration" type="number" min={5} max={480} step={5} defaultValue={s.duration_minutes} required className={inputCls} /></Field>
            <label className="flex items-center gap-2 pb-3"><input type="checkbox" name="active" defaultChecked={s.active} className="size-5" /><span className="text-sm font-semibold">Bookable</span></label>
            <button className={btnOutlineCls}>Save</button>
          </form></Card>))}</div>
      )}

      {tab === "dentists" && <DentistsTab selected={sp.dentist} rt={rt} />}

      {tab === "rules" && <RulesTab rt={rt} />}

      {tab === "holidays" && <HolidaysTab rt={rt} />}

      {tab === "notifications" && <NotificationsTab rt={rt} />}

      {tab === "clinic" && (
        <Card className="max-w-2xl"><h2 className="mb-2 font-semibold">Clinic information</h2>
          <p className="text-sm text-navy-700">Public clinic details (name, address, phone numbers, public hours text, social links) are currently maintained in <code>src/content/clinic.ts</code> and reviewed with the clinic before launch. Online editing of these details is a planned follow-up; booking hours above are already live and editable.</p></Card>
      )}
    </>
  );
}

async function RulesTab({ rt }: { rt: React.ReactNode }) {
  const r = await getRulesSetting();
  return (
    <Card className="max-w-xl"><h2 className="mb-3 font-semibold">Booking rules</h2>
      <form action={saveRulesAction} className="grid gap-4">{rt}
        <Field label="Time between bookable slots (minutes)"><input name="slotIntervalMinutes" type="number" min={5} max={120} defaultValue={r.slotIntervalMinutes} className={inputCls} /></Field>
        <Field label="Minimum notice (minutes)" hint="No online bookings closer to the start time than this."><input name="minLeadMinutes" type="number" min={0} defaultValue={r.minLeadMinutes} className={inputCls} /></Field>
        <Field label="How far ahead patients can book (days)"><input name="maxAdvanceDays" type="number" min={1} max={365} defaultValue={r.maxAdvanceDays} className={inputCls} /></Field>
        <div><button className={btnCls}>Save rules</button></div>
      </form></Card>
  );
}

async function NotificationsTab({ rt }: { rt: React.ReactNode }) {
  const n = await getNotificationPrefs();
  const box = (name: string, label: string, v: boolean) => <label className="flex items-center gap-3"><input type="checkbox" name={name} defaultChecked={v} className="size-5" /><span>{label}</span></label>;
  return (
    <Card className="max-w-xl"><h2 className="mb-1 font-semibold">Email notifications</h2>
      <p className="mb-4 text-sm text-navy-700">Preferences are stored now. Actual sending starts when the email provider is connected (Phase 5); until then messages stay queued and are never reported as delivered. WhatsApp can be added later.</p>
      <form action={saveNotificationsAction} className="grid gap-3">{rt}
        {box("patientRequestEmail", "Patient: booking request received", n.patientRequestEmail)}
        {box("patientConfirmationEmail", "Patient: appointment confirmed", n.patientConfirmationEmail)}
        {box("patientCancelEmail", "Patient: appointment cancelled / rescheduled", n.patientCancelEmail)}
        {box("clinicNewBookingEmail", "Clinic: new booking request", n.clinicNewBookingEmail)}
        <Field label="Clinic notification email"><input name="clinicEmail" type="email" defaultValue={n.clinicEmail} className={inputCls} /></Field>
        <div><button className={btnCls}>Save preferences</button></div>
      </form></Card>
  );
}

async function HolidaysTab({ rt }: { rt: React.ReactNode }) {
  const [hol, off, dentists] = await Promise.all([listHolidays(), listTimeOff(), listDentists()]);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card><h2 className="mb-3 font-semibold">Clinic holidays (closed all day)</h2>
        <form action={addHolidayAction} className="mb-4 grid gap-3 sm:grid-cols-[150px_1fr_auto] sm:items-end">{rt}
          <Field label="Date"><input type="date" name="date" required className={inputCls} /></Field><Field label="Name"><input name="name" required className={inputCls} /></Field><button className={btnCls}>Add</button></form>
        {hol.length === 0 ? <p className="text-sm text-navy-700">No holidays set.</p> : <ul className="space-y-2">{hol.map((h) => (
          <li key={h.holiday_date} className="flex items-center justify-between gap-2 rounded-2xl bg-white/80 p-3"><span><strong>{h.holiday_date}</strong> {h.name}</span>
            <form action={deleteHolidayAction}>{rt}<input type="hidden" name="date" value={h.holiday_date} /><button className={btnDangerCls} aria-label={`Remove ${h.name}`}>Remove</button></form></li>))}</ul>}
      </Card>
      <Card><h2 className="mb-3 font-semibold">Unavailable periods</h2>
        <form action={addTimeOffAction} className="mb-4 grid gap-3">{rt}
          <Field label="Who"><select name="dentistId" className={inputCls}><option value="">Whole clinic</option>{dentists.map((d) => <option key={d.id} value={d.id}>{d.full_name}</option>)}</select></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="From"><input type="date" name="from" required className={inputCls} /></Field><Field label="To (inclusive)"><input type="date" name="to" required className={inputCls} /></Field></div>
          <Field label="Reason (optional)"><input name="reason" maxLength={200} className={inputCls} /></Field><div><button className={btnCls}>Add period</button></div></form>
        {off.length === 0 ? <p className="text-sm text-navy-700">None upcoming.</p> : <ul className="space-y-2">{off.map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-2 rounded-2xl bg-white/80 p-3"><span>{t.dentist_name ?? "Whole clinic"}: {fmtDay(t.starts_at)} → {fmtDay(new Date(t.ends_at.getTime() - 1))}{t.reason ? ` (${t.reason})` : ""}</span>
            <form action={deleteTimeOffAction}>{rt}<input type="hidden" name="id" value={t.id} /><button className={btnDangerCls}>Remove</button></form></li>))}</ul>}
      </Card>
    </div>
  );
}

async function DentistsTab({ selected, rt }: { selected?: string; rt: React.ReactNode }) {
  const [dentists, services, staff] = await Promise.all([listDentists(), listAllServices(), listStaff()]);
  const cur = dentists.find((d) => d.id === selected);
  const avail = cur ? await getAvailability(cur.id) : [];
  return (
    <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
      <Card><h2 className="mb-3 font-semibold">Dentists</h2>
        <ul className="space-y-1">{dentists.map((d) => <li key={d.id}><Link href={`/admin/settings?tab=dentists&dentist=${d.id}`} className={cn("block rounded-xl px-3 py-2 hover:bg-brand-100", d.id === selected && "bg-brand-100 font-semibold")}>{d.full_name}{!d.bookable && " (hidden)"}</Link></li>)}
          <li><Link href="/admin/settings?tab=dentists&dentist=new" className="block rounded-xl px-3 py-2 font-semibold text-brand-700 hover:bg-brand-100">+ Add dentist</Link></li></ul></Card>
      {(cur || selected === "new") ? (
        <div className="space-y-6">
          <Card><h2 className="mb-3 font-semibold">{cur ? "Profile" : "New dentist"}</h2>
            <form action={saveDentistAction} className="grid gap-3">{rt}<input type="hidden" name="id" value={cur?.id ?? ""} />
              <div className="grid gap-3 sm:grid-cols-2"><Field label="Full name"><input name="fullName" defaultValue={cur?.full_name} required className={inputCls} /></Field><Field label="Title"><input name="title" defaultValue={cur?.title ?? "Dentist"} required className={inputCls} /></Field></div>
              <Field label="Qualifications" hint="Only publish credentials the dentist has confirmed."><input name="qualifications" defaultValue={cur?.qualifications ?? ""} className={inputCls} /></Field>
              <Field label="Biography"><textarea name="bio" rows={3} defaultValue={cur?.bio ?? ""} className={areaCls} /></Field>
              <Field label="Areas of practice (comma separated)"><input name="areas" defaultValue={cur?.practice_areas.join(", ")} className={inputCls} /></Field>
              <Field label="Linked staff login (optional)" hint="Lets this dentist sign in and see only their own appointments."><select name="staffId" defaultValue={cur?.staff_id ?? ""} className={inputCls}><option value="">None</option>{staff.filter((s) => s.role === "dentist").map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</select></Field>
              <fieldset><legend className="mb-1 text-sm font-semibold">Services offered</legend><div className="grid gap-1 sm:grid-cols-2">{services.map((s) => <label key={s.id} className="flex items-center gap-2"><input type="checkbox" name="serviceIds" value={s.id} defaultChecked={cur?.service_ids.includes(s.id)} className="size-5" />{s.title}</label>)}</div></fieldset>
              <label className="flex items-center gap-2"><input type="checkbox" name="bookable" defaultChecked={cur?.bookable ?? true} className="size-5" /><span className="font-semibold">Available for online booking</span></label>
              <div><button className={btnCls}>Save dentist</button></div>
            </form></Card>
          {cur && (
            <Card><h2 className="mb-1 font-semibold">Weekly availability</h2><p className="mb-4 text-sm text-navy-700">Working hours for {cur.full_name}. Slots are only offered where these overlap the clinic opening hours. No hours set = no bookable times.</p>
              <form action={saveAvailabilityAction} className="grid gap-4">{rt}<input type="hidden" name="dentistId" value={cur.id} /><WeekForm prefix="d" rows={avail.map((a) => ({ weekday: a.weekday, starts: a.starts, ends: a.ends }))} /><div><button className={btnCls}>Save availability</button></div></form></Card>
          )}
        </div>
      ) : <Card><p className="text-navy-700">Select a dentist to edit their profile, services and weekly availability.</p></Card>}
    </div>
  );
}
