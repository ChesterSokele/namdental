import Link from "next/link";
import { Card, PageTitle, btnOutlineCls } from "@/components/admin/ui";
import { cn } from "@/lib/utils";
import { listAppointments, type AppointmentRow } from "@/server/admin/appointments";
import { requireAppointmentAccess } from "@/server/auth/session";
import { addDays, dateInTz, formatTime, weekdayOf, zonedToUtc } from "@/lib/time";

export const metadata = { title: "Calendar" };
type View = "day" | "week" | "month";
const statusDot: Record<string, string> = { pending: "bg-amber-400", confirmed: "bg-brand-500", completed: "bg-green-600", cancelled: "bg-red-500", no_show: "bg-slate-500" };

function monthStart(d: string) { return d.slice(0, 8) + "01"; }
function addMonths(d: string, n: number) { const [y, m] = d.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); return t.toISOString().slice(0, 10); }
function mondayOf(d: string) { const wd = weekdayOf(d); return addDays(d, wd === 0 ? -6 : 1 - wd); }
const label = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...o }).format(new Date(d + "T12:00:00Z"));

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ view?: string; date?: string }> }) {
  const staff = await requireAppointmentAccess();
  const sp = await searchParams;
  const view: View = sp.view === "day" || sp.view === "month" ? sp.view : "week";
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : dateInTz(new Date());
  const today = dateInTz(new Date());

  let start: string, end: string, prev: string, next: string, title: string;
  if (view === "day") { start = date; end = addDays(date, 1); prev = addDays(date, -1); next = addDays(date, 1); title = label(date, { dateStyle: "full" }); }
  else if (view === "week") { start = mondayOf(date); end = addDays(start, 7); prev = addDays(start, -7); next = addDays(start, 7); title = `Week of ${label(start, { day: "numeric", month: "long", year: "numeric" })}`; }
  else { const ms = monthStart(date); start = mondayOf(ms); end = addDays(mondayOf(addDays(addMonths(ms, 1), -1)), 7); prev = addMonths(ms, -1); next = addMonths(ms, 1); title = label(ms, { month: "long", year: "numeric" }); }

  const { rows } = await listAppointments(staff, { from: zonedToUtc(start, "00:00"), to: zonedToUtc(end, "00:00") });
  const byDay = new Map<string, AppointmentRow[]>();
  for (const a of rows) { const k = dateInTz(a.starts_at); byDay.set(k, [...(byDay.get(k) ?? []), a]); }
  const href = (v: View, d: string) => `/admin/calendar?view=${v}&date=${d}`;
  const days = Array.from({ length: (view === "day" ? 1 : view === "week" ? 7 : Math.round((Date.parse(end) - Date.parse(start)) / 86400000)) }, (_, i) => addDays(start, i));

  const chip = (a: AppointmentRow) => (
    <Link key={a.id} href={`/admin/appointments/${a.id}`} className="flex min-w-0 items-center gap-1.5 rounded-lg bg-white/80 px-2 py-1 text-xs hover:bg-brand-50">
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", statusDot[a.status])} />
      <span className="font-semibold">{formatTime(a.starts_at)}</span><span className="truncate">{a.patient_name}</span><span className="sr-only">, {a.status}</span>
    </Link>
  );

  return (
    <>
      <PageTitle title="Calendar">
        {(["day", "week", "month"] as View[]).map((v) => <Link key={v} href={href(v, date)} aria-current={v === view ? "page" : undefined} className={cn(btnOutlineCls, v === view && "!border-brand-700 !bg-brand-700 !text-white")}>{v[0].toUpperCase() + v.slice(1)}</Link>)}
        <Link className={btnOutlineCls} href="/admin/appointments">List view</Link>
      </PageTitle>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link className={btnOutlineCls} href={href(view, prev)}>Previous</Link>
        <h2 className="order-last w-full text-center font-semibold sm:order-none sm:w-auto">{title}</h2>
        <div className="flex gap-2"><Link className={btnOutlineCls} href={href(view, today)}>Today</Link><Link className={btnOutlineCls} href={href(view, next)}>Next</Link></div>
      </div>
      {view === "day" ? (
        <Card>{(byDay.get(date) ?? []).length === 0 ? <p className="text-navy-700">No appointments on this day.</p> : <div className="space-y-2">{(byDay.get(date) ?? []).map((a) => (
          <Link key={a.id} href={`/admin/appointments/${a.id}`} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/80 p-3 hover:bg-brand-50">
            <span className="w-28 font-semibold">{formatTime(a.starts_at)}–{formatTime(a.ends_at)}</span><span className={cn("size-2.5 rounded-full", statusDot[a.status])} /><span>{a.patient_name}</span><span className="text-navy-700">{a.service_title} · {a.dentist_name} · {a.status.replace("_", "-")}</span></Link>))}</div>}</Card>
      ) : (
        <>
          {view === "month" && <div aria-hidden className="mb-1 hidden grid-cols-7 gap-2 text-center text-xs font-semibold text-navy-700 md:grid">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d}>{d}</span>)}</div>}
          <div className="grid grid-cols-1 gap-2 md:grid-cols-7 [&>*]:min-w-0">
            {days.map((d) => {
              const list = byDay.get(d) ?? [];
              const outside = view === "month" && d.slice(0, 7) !== monthStart(date).slice(0, 7);
              return (
                <div key={d} className={cn("glass min-h-24 overflow-hidden rounded-2xl p-2", outside && "!bg-white/30 !shadow-none", view === "month" && list.length === 0 && "hidden md:block", d === today && "ring-2 ring-brand-700")}>
                  <Link href={href("day", d)} className="mb-1 block text-xs font-semibold text-navy-700 hover:underline">{label(d, { weekday: "short", day: "numeric", month: view === "month" ? undefined : "short" })}</Link>
                  <div className="space-y-1">{(view === "month" ? list.slice(0, 3) : list).map(chip)}{view === "month" && list.length > 3 && <Link className="text-xs font-semibold text-brand-700" href={href("day", d)}>+{list.length - 3} more</Link>}</div>
                </div>
              );
            })}
          </div>
        </>
      )}
      <p className="mt-4 flex flex-wrap gap-4 text-xs text-navy-700">{Object.entries(statusDot).map(([s, c]) => <span key={s} className="flex items-center gap-1.5"><span className={cn("size-2.5 rounded-full", c)} />{s.replace("_", "-")}</span>)}</p>
    </>
  );
}
