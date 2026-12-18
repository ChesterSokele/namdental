"use server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { dispatchSafely, retryFailed } from "@/server/notifications/dispatch";
import { z } from "zod";
import { audit } from "@/server/audit";
import { can } from "@/server/auth/permissions";
import { requireAppointmentAccess, requirePermission, type CurrentStaff } from "@/server/auth/session";
import { getAppointment } from "@/server/admin/appointments";
import { manualPatientSchema, registerPatient, updatePatientNotes } from "@/server/admin/patients";
import { AdminError, createStaff, resetStaffPassword, staffSchema, updateStaff } from "@/server/admin/staff";
import {
  defaultNotificationPrefs, rulesSchema, saveBusinessHours, saveDentistAvailability, saveNotificationPrefs, saveRules, type DayHours,
} from "@/server/admin/settings";
import { createBooking, SlotUnavailableError } from "@/server/booking/create";
import { changeStatus, InvalidTransitionError, reschedule, type Status } from "@/server/booking/manage";
import { query } from "@/server/db/pool";
import { dateInTz } from "@/lib/time";

// Every action authorizes on the server first. Next.js also verifies the Origin header of server-action POSTs (CSRF).

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "");
const uuid = z.uuid();
const back = (fd: FormData, fallback: string) => {
  const to = text(fd, "returnTo");
  return to.startsWith("/admin") && !to.startsWith("//") ? to : fallback;
};
const flash = (to: string, kind: "ok" | "err", msg: string): never => {
  const u = new URL(to, "http://x");
  u.searchParams.delete("ok"); u.searchParams.delete("err");
  u.searchParams.set(kind, msg);
  redirect(u.pathname + u.search);
};
const failure = (e: unknown): string =>
  e instanceof AdminError || e instanceof InvalidTransitionError ? e.message
  : e instanceof SlotUnavailableError ? "That time is no longer available."
  : e instanceof z.ZodError ? "Please check the form values."
  : (console.error("admin action failed", (e as Error).message), "Something went wrong. Nothing was changed.");

async function guarded(fd: FormData, fallback: string, fn: () => Promise<string>): Promise<never> {
  const to = back(fd, fallback);
  let msg: string;
  try { msg = await fn(); } catch (e) {
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: string }).digest).startsWith("NEXT_REDIRECT")) throw e;
    return flash(to, "err", failure(e));
  }
  return flash(to, "ok", msg);
}

/* ---------- appointments ---------- */
const OPS: Record<string, Status> = { confirm: "confirmed", cancel: "cancelled", complete: "completed", no_show: "no_show" };

async function loadScoped(staff: CurrentStaff, id: string) {
  const a = await getAppointment(staff, uuid.parse(id)); // scoped: dentists only get their own
  if (!a) throw new AdminError("Appointment not found.");
  return a;
}

export async function appointmentOpAction(fd: FormData) {
  const staff = await requireAppointmentAccess();
  const id = text(fd, "id"), op = text(fd, "op");
  await guarded(fd, `/admin/appointments/${id}`, async () => {
    const to = OPS[op];
    if (!to) throw new AdminError("Unknown action.");
    // Dentists may only record the outcome of their own appointments.
    if (!can(staff.role, "appointments:manage_all") && !["completed", "no_show"].includes(to)) throw new AdminError("You can only mark your own appointments completed or no-show.");
    await loadScoped(staff, id);
    await changeStatus(id, to, staff.id);
    after(dispatchSafely);
    return `Appointment marked ${to.replace("_", "-")}.`;
  });
}

export async function rescheduleAction(fd: FormData) {
  const staff = await requirePermission("appointments:manage_all");
  const id = text(fd, "id");
  await guarded(fd, `/admin/appointments/${id}`, async () => {
    await loadScoped(staff, id);
    const when = new Date(text(fd, "startsAt"));
    if (Number.isNaN(when.getTime())) throw new AdminError("Choose a time.");
    await reschedule(id, when, staff.id);
    after(dispatchSafely);
    return "Appointment rescheduled.";
  });
}

export async function bookForPatientAction(fd: FormData) {
  const staff = await requirePermission("patients:write");
  const patientId = text(fd, "patientId");
  await guarded(fd, `/admin/patients/${patientId}`, async () => {
    const p = (await query<{ full_name: string; phone: string; email: string | null; preferred_contact: "phone" | "whatsapp" | "email" }>(
      "SELECT full_name, phone, email, preferred_contact FROM patients WHERE id = $1", [uuid.parse(patientId)])).rows[0];
    if (!p) throw new AdminError("Patient not found.");
    const b = await createBooking(
      { serviceId: uuid.parse(text(fd, "serviceId")), dentistId: text(fd, "dentistId") === "any" ? "any" : uuid.parse(text(fd, "dentistId")), startsAt: new Date(text(fd, "startsAt")).toISOString(),
        fullName: p.full_name, phone: p.phone, email: p.email ?? "no-email@invalid.example", contactMethod: p.preferred_contact, consent: true },
      { status: "confirmed", actorStaffId: staff.id, patientId, skipPatientEmail: !p.email },
    );
    after(dispatchSafely);
    return `Booked and confirmed (${b.reference}).`;
  });
}

/* ---------- patients ---------- */
export async function registerPatientAction(fd: FormData) {
  const staff = await requirePermission("patients:write");
  let id: string;
  try {
    id = await registerPatient(staff, manualPatientSchema.parse({ fullName: text(fd, "fullName"), phone: text(fd, "phone"), email: text(fd, "email"), contactMethod: text(fd, "contactMethod"), notes: text(fd, "notes") }));
  } catch (e) { return flash("/admin/patients/new", "err", failure(e)); }
  return flash(`/admin/patients/${id}`, "ok", "Patient registered.");
}

export async function patientNotesAction(fd: FormData) {
  const staff = await requirePermission("patients:write");
  const id = text(fd, "id");
  await guarded(fd, `/admin/patients/${id}`, async () => { await updatePatientNotes(staff, uuid.parse(id), text(fd, "notes")); return "Notes saved."; });
}

/* ---------- staff ---------- */
export async function createStaffAction(fd: FormData) {
  const staff = await requirePermission("staff:manage");
  await guarded(fd, "/admin/staff", async () => {
    await createStaff(staff, staffSchema.parse({ email: text(fd, "email"), fullName: text(fd, "fullName"), role: text(fd, "role"), password: text(fd, "password") }));
    return "Staff member added.";
  });
}
export async function updateStaffAction(fd: FormData) {
  const staff = await requirePermission("staff:manage");
  await guarded(fd, "/admin/staff", async () => {
    await updateStaff(staff, uuid.parse(text(fd, "id")), { role: staffSchema.shape.role.parse(text(fd, "role")), active: fd.get("active") === "on" });
    return "Staff member updated.";
  });
}
export async function resetPasswordAction(fd: FormData) {
  const staff = await requirePermission("staff:manage");
  await guarded(fd, "/admin/staff", async () => { await resetStaffPassword(staff, uuid.parse(text(fd, "id")), text(fd, "password")); return "Password reset. The user has been signed out."; });
}

/* ---------- dentists ---------- */
const dentistSchema = z.object({
  id: z.uuid().optional(), fullName: z.string().trim().min(2).max(100), title: z.string().trim().min(2).max(100),
  qualifications: z.string().trim().max(500).optional(), bio: z.string().trim().max(2000).optional(), areas: z.string().trim().max(500).optional(),
  staffId: z.union([z.uuid(), z.literal("")]).optional(),
});
export async function saveDentistAction(fd: FormData) {
  const staff = await requirePermission("settings:manage");
  await guarded(fd, "/admin/settings?tab=dentists", async () => {
    const d = dentistSchema.parse({ id: text(fd, "id") || undefined, fullName: text(fd, "fullName"), title: text(fd, "title"), qualifications: text(fd, "qualifications"), bio: text(fd, "bio"), areas: text(fd, "areas"), staffId: text(fd, "staffId") });
    const areas = (d.areas ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    const serviceIds = fd.getAll("serviceIds").map(String).filter((s) => uuid.safeParse(s).success);
    const bookable = fd.get("bookable") === "on";
    let id = d.id;
    if (id) {
      await query("UPDATE dentists SET full_name=$2, title=$3, qualifications=$4, bio=$5, practice_areas=$6, bookable=$7, staff_id=$8 WHERE id=$1",
        [id, d.fullName, d.title, d.qualifications || null, d.bio || null, areas, bookable, d.staffId || null]);
    } else {
      id = (await query<{ id: string }>("INSERT INTO dentists (full_name,title,qualifications,bio,practice_areas,bookable,staff_id) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id",
        [d.fullName, d.title, d.qualifications || null, d.bio || null, areas, bookable, d.staffId || null])).rows[0].id;
    }
    await query("DELETE FROM dentist_services WHERE dentist_id = $1", [id]);
    for (const s of serviceIds) await query("INSERT INTO dentist_services VALUES ($1,$2)", [id, s]);
    await audit({ actorStaffId: staff.id, actor: "staff", action: "dentist_saved", entity: "dentist", entityId: id });
    return "Dentist saved.";
  });
}

function parseWeek(fd: FormData, prefix: string): DayHours[] {
  const days: DayHours[] = [];
  for (let wd = 0; wd < 7; wd++) {
    const windows: DayHours["windows"] = [];
    for (const slot of [1, 2]) {
      const o = text(fd, `${prefix}_${wd}_${slot}_open`), c = text(fd, `${prefix}_${wd}_${slot}_close`);
      if (!o && !c) continue;
      if (!/^\d{2}:\d{2}$/.test(o) || !/^\d{2}:\d{2}$/.test(c) || c <= o) throw new AdminError("Each opening window needs a start before its end.");
      windows.push({ opens: o, closes: c });
    }
    days.push({ weekday: wd, windows });
  }
  return days;
}

export async function saveAvailabilityAction(fd: FormData) {
  const staff = await requirePermission("settings:manage");
  await guarded(fd, "/admin/settings?tab=dentists", async () => {
    await saveDentistAvailability(staff, uuid.parse(text(fd, "dentistId")), parseWeek(fd, "d"));
    return "Dentist availability saved.";
  });
}

/* ---------- settings ---------- */
export async function saveHoursAction(fd: FormData) {
  const staff = await requirePermission("settings:manage");
  await guarded(fd, "/admin/settings?tab=hours", async () => { await saveBusinessHours(staff, parseWeek(fd, "h")); return "Opening hours saved."; });
}
export async function saveRulesAction(fd: FormData) {
  const staff = await requirePermission("settings:manage");
  await guarded(fd, "/admin/settings?tab=rules", async () => {
    await saveRules(staff, rulesSchema.parse({ slotIntervalMinutes: text(fd, "slotIntervalMinutes"), minLeadMinutes: text(fd, "minLeadMinutes"), maxAdvanceDays: text(fd, "maxAdvanceDays") }));
    return "Booking rules saved.";
  });
}
export async function saveNotificationsAction(fd: FormData) {
  const staff = await requirePermission("settings:manage");
  await guarded(fd, "/admin/settings?tab=notifications", async () => {
    const email = z.union([z.email(), z.literal("")]).parse(text(fd, "clinicEmail"));
    await saveNotificationPrefs(staff, { ...defaultNotificationPrefs, patientRequestEmail: fd.get("patientRequestEmail") === "on", patientConfirmationEmail: fd.get("patientConfirmationEmail") === "on", patientCancelEmail: fd.get("patientCancelEmail") === "on", clinicNewBookingEmail: fd.get("clinicNewBookingEmail") === "on", clinicEmail: email });
    return "Notification preferences saved.";
  });
}
export async function saveServiceAction(fd: FormData) {
  const staff = await requirePermission("settings:manage");
  await guarded(fd, "/admin/settings?tab=services", async () => {
    const s = z.object({ id: z.uuid(), title: z.string().trim().min(2).max(100), summary: z.string().trim().max(500), duration: z.coerce.number().int().min(5).max(480) })
      .parse({ id: text(fd, "id"), title: text(fd, "title"), summary: text(fd, "summary"), duration: text(fd, "duration") });
    await query("UPDATE services SET title=$2, summary=$3, duration_minutes=$4, active=$5 WHERE id=$1", [s.id, s.title, s.summary, s.duration, fd.get("active") === "on"]);
    await audit({ actorStaffId: staff.id, actor: "staff", action: "service_updated", entity: "service", entityId: s.id });
    return "Service saved. (Existing appointments keep their original length.)";
  });
}
export async function addHolidayAction(fd: FormData) {
  const staff = await requirePermission("settings:manage");
  await guarded(fd, "/admin/settings?tab=holidays", async () => {
    const h = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), name: z.string().trim().min(2).max(100) }).parse({ date: text(fd, "date"), name: text(fd, "name") });
    await query("INSERT INTO holidays (holiday_date, name) VALUES ($1,$2) ON CONFLICT (holiday_date) DO UPDATE SET name = EXCLUDED.name", [h.date, h.name]);
    await audit({ actorStaffId: staff.id, actor: "staff", action: "holiday_added", entity: "holiday", entityId: h.date });
    return "Holiday saved. Note: it does not cancel existing appointments on that day.";
  });
}
export async function deleteHolidayAction(fd: FormData) {
  const staff = await requirePermission("settings:manage");
  await guarded(fd, "/admin/settings?tab=holidays", async () => {
    const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(text(fd, "date"));
    await query("DELETE FROM holidays WHERE holiday_date = $1", [date]);
    await audit({ actorStaffId: staff.id, actor: "staff", action: "holiday_deleted", entity: "holiday", entityId: date });
    return "Holiday removed.";
  });
}
export async function addTimeOffAction(fd: FormData) {
  const staff = await requirePermission("settings:manage");
  await guarded(fd, "/admin/settings?tab=holidays", async () => {
    const t = z.object({ dentistId: z.union([z.uuid(), z.literal("")]), from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), reason: z.string().trim().max(200) })
      .parse({ dentistId: text(fd, "dentistId"), from: text(fd, "from"), to: text(fd, "to"), reason: text(fd, "reason") });
    if (t.to < t.from) throw new AdminError("The end date must not be before the start date.");
    const { zonedToUtc, addDays } = await import("@/lib/time");
    await query("INSERT INTO time_off (dentist_id, starts_at, ends_at, reason) VALUES ($1,$2,$3,$4)", [t.dentistId || null, zonedToUtc(t.from, "00:00"), zonedToUtc(addDays(t.to, 1), "00:00"), t.reason || null]);
    await audit({ actorStaffId: staff.id, actor: "staff", action: "time_off_added", entity: "time_off", metadata: { today: dateInTz(new Date()) } });
    return "Unavailable period saved.";
  });
}
export async function deleteTimeOffAction(fd: FormData) {
  const staff = await requirePermission("settings:manage");
  await guarded(fd, "/admin/settings?tab=holidays", async () => {
    const id = uuid.parse(text(fd, "id"));
    await query("DELETE FROM time_off WHERE id = $1", [id]);
    await audit({ actorStaffId: staff.id, actor: "staff", action: "time_off_deleted", entity: "time_off", entityId: id });
    return "Unavailable period removed.";
  });
}

/* ---------- notifications ---------- */
export async function retryNotificationAction(fd: FormData) {
  const staff = await requirePermission("settings:manage");
  await guarded(fd, "/admin/notifications", async () => {
    const id = uuid.parse(text(fd, "id"));
    await retryFailed(id);
    await audit({ actorStaffId: staff.id, actor: "staff", action: "notification_retry", entity: "notification", entityId: id });
    after(dispatchSafely);
    return "Queued for another attempt.";
  });
}
