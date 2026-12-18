"use client";
import { AnimatePresence, m } from "motion/react";
import { CalendarCheck, CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { addDays, dateInTz, formatDateTime, formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";

export type WizardData = {
  services: { id: string; slug: string; title: string; summary: string; durationMinutes: number }[];
  dentists: { id: string; name: string; title: string; serviceIds: string[] }[];
};

type Contact = "phone" | "whatsapp" | "email";
type Slots = { dentistId: string; slots: string[] }[];
const STEPS = ["Service", "Dentist", "Date & time", "Your details", "Review"] as const;

export function BookingWizard({ data, initialServiceSlug }: { data: WizardData; initialServiceSlug?: string }) {
  const initial = data.services.find((s) => s.slug === initialServiceSlug);
  const [step, setStep] = useState(initial ? 1 : 0);
  const [serviceId, setServiceId] = useState(initial?.id ?? "");
  const [dentistId, setDentistId] = useState<string>("any");
  const [date, setDate] = useState(dateInTz(new Date()));
  const [slots, setSlots] = useState<Slots | null>(null);
  const [slotsError, setSlotsError] = useState(false);
  const [startsAt, setStartsAt] = useState("");
  const [form, setForm] = useState({ fullName: "", phone: "", email: "", contactMethod: "phone" as Contact, note: "", consent: false, website: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [done, setDone] = useState<{ reference: string; token: string; startsAt: string } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const service = data.services.find((s) => s.id === serviceId);
  const dentistsForService = useMemo(() => data.dentists.filter((d) => d.serviceIds.includes(serviceId)), [data.dentists, serviceId]);
  const today = dateInTz(new Date());

  useEffect(() => { headingRef.current?.focus(); }, [step, done]);

  const loadSlots = useCallback(async () => {
    if (!serviceId) return;
    setSlots(null); setSlotsError(false); setStartsAt("");
    try {
      const r = await fetch(`/api/availability?serviceId=${serviceId}&date=${date}&dentistId=${dentistId}`);
      if (!r.ok) throw new Error();
      setSlots((await r.json()).dentists);
    } catch { setSlotsError(true); }
  }, [serviceId, date, dentistId]);
  useEffect(() => { if (step === 2) void loadSlots(); }, [step, loadSlots]);

  const timeOptions = useMemo(() => Array.from(new Set((slots ?? []).flatMap((s) => s.slots))).sort(), [slots]);

  function validate() {
    const e: Record<string, string> = {};
    if (form.fullName.trim().length < 2) e.fullName = "Enter your full name.";
    if (!/^[+\d][\d\s()-]{6,19}$/.test(form.phone.trim())) e.phone = "Enter a valid phone number.";
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = "Enter a valid email address.";
    if (form.note.length > 300) e.note = "Please keep the note under 300 characters.";
    if (!form.consent) e.consent = "Please agree to continue.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submit() {
    setSubmitting(true); setSubmitError("");
    try {
      const r = await fetch("/api/bookings", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serviceId, dentistId, startsAt, ...form, fullName: form.fullName.trim(), phone: form.phone.trim(), email: form.email.trim() }),
      });
      const j = await r.json();
      if (r.status === 201) { setDone(j); return; }
      setSubmitError(j.error ?? "Something went wrong.");
      if (r.status === 409) { setStep(2); void loadSlots(); }
    } catch { setSubmitError("Network problem. Your booking was not saved. Please try again."); }
    finally { setSubmitting(false); }
  }

  if (done) {
    const manage = `/booking/manage?ref=${done.reference}&token=${done.token}`;
    return (
      <div className="glass max-w-2xl rounded-3xl p-8" role="status">
        <CheckCircle2 aria-hidden className="size-12 text-success" />
        <h2 ref={headingRef} tabIndex={-1} className="mt-4 text-2xl font-bold outline-none">Appointment request received</h2>
        <p className="mt-2 text-navy-700">Your slot is reserved as <strong>pending</strong> until the clinic confirms it. They will contact you by {form.contactMethod === "email" ? "email" : form.contactMethod}.</p>
        <dl className="mt-6 space-y-2">
          <div><dt className="text-sm text-navy-700">Booking reference</dt><dd className="font-mono text-2xl font-bold">{done.reference}</dd></div>
          <div><dt className="text-sm text-navy-700">Service</dt><dd>{service?.title}</dd></div>
          <div><dt className="text-sm text-navy-700">When</dt><dd>{formatDateTime(new Date(done.startsAt))}</dd></div>
        </dl>
        <p className="mt-6 rounded-2xl bg-brand-50 p-4 text-sm text-navy-800">Save this page&apos;s link to cancel or ask to reschedule. It is private to you — anyone with it can manage this booking.<br />
          <Link className="break-all font-medium text-brand-700 underline" href={manage}>Manage this booking</Link></p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl">
      <ol className="mb-6 flex flex-wrap gap-2" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined} className={cn("rounded-full px-3 py-1 text-sm", i === step ? "bg-brand-700 text-white" : i < step ? "bg-brand-100 text-brand-700" : "bg-white text-navy-700")}>
            {i + 1}. {s}
          </li>
        ))}
      </ol>
      <AnimatePresence mode="wait">
        <m.div key={step} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }} className="glass rounded-3xl p-6 sm:p-8">
          <h2 ref={headingRef} tabIndex={-1} className="mb-5 text-2xl font-bold outline-none">{["Choose a service", "Choose a dentist", "Pick a date and time", "Your details", "Review your request"][step]}</h2>

          {step === 0 && (
            <fieldset><legend className="sr-only">Service</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {data.services.map((s) => (
                  <label key={s.id} className={cn("flex min-h-14 cursor-pointer flex-col rounded-2xl border p-4 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-brand-700", serviceId === s.id ? "border-brand-700 bg-brand-50" : "border-navy-900/15 bg-white hover:border-brand-500")}>
                    <input type="radio" name="service" className="sr-only" checked={serviceId === s.id} onChange={() => { setServiceId(s.id); setDentistId("any"); }} />
                    <span className="font-semibold">{s.title}</span>
                    <span className="text-sm text-navy-700">{s.durationMinutes} min</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {step === 1 && (
            <fieldset><legend className="sr-only">Dentist</legend>
              <div className="grid gap-3">
                {[{ id: "any", name: "No preference", title: "First available dentist" }, ...dentistsForService].map((d) => (
                  <label key={d.id} className={cn("flex min-h-14 cursor-pointer flex-col rounded-2xl border p-4 has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-brand-700", dentistId === d.id ? "border-brand-700 bg-brand-50" : "border-navy-900/15 bg-white hover:border-brand-500")}>
                    <input type="radio" name="dentist" className="sr-only" checked={dentistId === d.id} onChange={() => setDentistId(d.id)} />
                    <span className="font-semibold">{d.name}</span><span className="text-sm text-navy-700">{d.title}</span>
                  </label>
                ))}
              </div>
              {dentistsForService.length === 0 && <p role="alert" className="mt-3 text-danger">No dentist is currently available for this service. Please call the clinic.</p>}
            </fieldset>
          )}

          {step === 2 && (
            <div>
              <label htmlFor="date" className="font-semibold">Date</label>
              <input id="date" type="date" min={today} max={addDays(today, 60)} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="mt-2 block h-12 w-full rounded-xl border border-navy-900/20 bg-white px-4 sm:w-64" />
              <p className="mb-2 mt-6 font-semibold" id="times-label">Available times <span className="font-normal text-navy-700">(Windhoek time)</span></p>
              <div aria-live="polite" aria-labelledby="times-label">
                {slots === null && !slotsError && <p className="flex items-center gap-2 text-navy-700"><Loader2 aria-hidden className="size-4 animate-spin" />Loading times…</p>}
                {slotsError && <p role="alert" className="text-danger">Could not load times. <button className="underline" onClick={() => void loadSlots()}>Try again</button></p>}
                {slots && timeOptions.length === 0 && <p className="text-navy-700">No times available on this date. Please choose another day.</p>}
                {slots && timeOptions.length > 0 && (
                  <div role="radiogroup" aria-labelledby="times-label" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {timeOptions.map((t) => (
                      <button key={t} type="button" role="radio" aria-checked={startsAt === t} onClick={() => setStartsAt(t)}
                        className={cn("h-12 rounded-xl border font-medium", startsAt === t ? "border-brand-700 bg-brand-700 text-white" : "border-navy-900/15 bg-white hover:border-brand-500")}>
                        {formatTime(new Date(t))}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <form className="grid gap-4" noValidate onSubmit={(e) => { e.preventDefault(); if (validate()) setStep(4); }}>
              <Field id="fullName" label="Full name" error={errors.fullName}><input id="fullName" autoComplete="name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className={inputCls} aria-invalid={!!errors.fullName} aria-describedby={errors.fullName ? "fullName-err" : undefined} /></Field>
              <Field id="phone" label="Telephone number" error={errors.phone}><input id="phone" type="tel" autoComplete="tel" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} aria-invalid={!!errors.phone} aria-describedby={errors.phone ? "phone-err" : undefined} /></Field>
              <Field id="email" label="Email address" error={errors.email}><input id="email" type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputCls} aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-err" : undefined} /></Field>
              <Field id="contact" label="Preferred contact method">
                <select id="contact" value={form.contactMethod} onChange={(e) => setForm({ ...form, contactMethod: e.target.value as Contact })} className={inputCls}>
                  <option value="phone">Phone call</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option>
                </select>
              </Field>
              <Field id="note" label="Short note (optional)" error={errors.note} hint="Please do not include medical details or personal health information.">
                <textarea id="note" rows={3} maxLength={300} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className={cn(inputCls, "h-auto py-3")} aria-describedby="note-hint" />
              </Field>
              <div className="sr-only" aria-hidden><label>Leave empty<input tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /></label></div>
              <div>
                <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 size-5" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} aria-describedby={errors.consent ? "consent-err" : undefined} />
                  <span className="text-sm">I agree that the clinic may store and use these details to manage my appointment, as described in the <Link href="/privacy" className="font-medium text-brand-700 underline" target="_blank">privacy notice</Link>.</span></label>
                {errors.consent && <p id="consent-err" role="alert" className="mt-1 text-sm text-danger">{errors.consent}</p>}
              </div>
              <div className="flex gap-3"><Button type="button" variant="outline" onClick={() => setStep(2)}>Back</Button><Button type="submit">Review</Button></div>
            </form>
          )}

          {step === 4 && (
            <div>
              <dl className="grid gap-3 sm:grid-cols-2">
                <Item k="Service" v={service?.title} /><Item k="Dentist" v={dentistId === "any" ? "First available" : data.dentists.find((d) => d.id === dentistId)?.name} />
                <Item k="When" v={formatDateTime(new Date(startsAt))} /><Item k="Duration" v={`${service?.durationMinutes} min`} />
                <Item k="Name" v={form.fullName} /><Item k="Telephone" v={form.phone} /><Item k="Email" v={form.email} /><Item k="Contact via" v={form.contactMethod} />
                {form.note && <Item k="Note" v={form.note} />}
              </dl>
              {submitError && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-danger">{submitError}</p>}
              <div className="mt-6 flex gap-3"><Button variant="outline" onClick={() => setStep(3)} disabled={submitting}>Back</Button>
                <Button onClick={submit} disabled={submitting}>{submitting ? <Loader2 aria-hidden className="size-5 animate-spin" /> : <CalendarCheck aria-hidden className="size-5" />}Submit request</Button></div>
            </div>
          )}

          {step < 3 && (
            <div className="mt-6 flex gap-3">
              {step > 0 && <Button variant="outline" onClick={() => setStep(step - 1)}>Back</Button>}
              <Button onClick={() => setStep(step + 1)} disabled={(step === 0 && !serviceId) || (step === 1 && dentistsForService.length === 0) || (step === 2 && !startsAt)}>Continue</Button>
            </div>
          )}
          {submitError && step === 2 && <p role="alert" className="mt-4 text-danger">{submitError}</p>}
        </m.div>
      </AnimatePresence>
    </div>
  );
}

const inputCls = "block h-12 w-full rounded-xl border border-navy-900/20 bg-white px-4";
function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (<div><label htmlFor={id} className="mb-1 block font-semibold">{label}</label>{children}{hint && <p id={`${id}-hint`} className="mt-1 text-sm text-navy-700">{hint}</p>}{error && <p id={`${id}-err`} role="alert" className="mt-1 text-sm text-danger">{error}</p>}</div>);
}
function Item({ k, v }: { k: string; v?: string }) { return <div><dt className="text-sm text-navy-700">{k}</dt><dd className="font-medium">{v}</dd></div>; }
