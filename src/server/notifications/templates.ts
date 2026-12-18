import { clinic, siteUrl } from "@/content/clinic";

export type TemplateContext = {
  reference: string; patientName: string; service: string; dentist: string; when: string; manageUrl: string | null; kind?: string;
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const contactLine = `${clinic.name}, ${clinic.address.street}, ${clinic.address.locality} (${clinic.address.landmark}). Phone: ${clinic.phones.bookings[0].display}.`;

type Rendered = { subject: string; text: string; html: string };

function layout(heading: string, lines: string[], ctx: TemplateContext, includeLink: boolean): Rendered {
  const details = [`Reference: ${ctx.reference}`, `Service: ${ctx.service}`, `Dentist: ${ctx.dentist}`, `When: ${ctx.when} (Windhoek time)`];
  const link = includeLink && ctx.manageUrl ? `Need to cancel or reschedule? Use your private link: ${ctx.manageUrl}` : "";
  const text = [heading, "", ...lines, "", ...details, "", link, "", contactLine].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");
  const html = `<div style="font-family:Arial,sans-serif;color:#0b2545;max-width:560px;margin:auto">
<h2 style="color:#0369a1">${esc(heading)}</h2>
${lines.map((l) => `<p>${esc(l)}</p>`).join("")}
<table style="border-collapse:collapse;margin:16px 0">${details.map((d) => { const [k, ...v] = d.split(": "); return `<tr><td style="padding:4px 12px 4px 0;color:#475569">${esc(k)}</td><td style="padding:4px 0"><strong>${esc(v.join(": "))}</strong></td></tr>`; }).join("")}</table>
${link && ctx.manageUrl ? `<p><a href="${esc(ctx.manageUrl)}" style="color:#0369a1">Cancel or reschedule this booking</a></p>` : ""}
<hr style="border:none;border-top:1px solid #e2e8f0"><p style="font-size:12px;color:#475569">${esc(contactLine)}</p></div>`;
  return { subject: heading, text, html };
}

export const TEMPLATES = ["booking_received", "booking_confirmed", "booking_cancelled", "booking_rescheduled", "clinic_new_booking", "clinic_patient_request"] as const;
export type TemplateName = (typeof TEMPLATES)[number];

export function render(template: string, ctx: TemplateContext): Rendered | null {
  switch (template as TemplateName) {
    case "booking_received":
      return layout(`We received your appointment request, ${ctx.patientName.split(" ")[0]}`, ["Your time is reserved as pending until the clinic confirms it. We will contact you using your preferred method.", "This message is not a confirmation."], ctx, true);
    case "booking_confirmed":
      return layout("Your appointment is confirmed", [`Hello ${ctx.patientName.split(" ")[0]}, your appointment has been confirmed.`], ctx, true);
    case "booking_cancelled":
      return layout("Your appointment was cancelled", ["Your appointment has been cancelled. To book a new time, visit our website or call the clinic."], ctx, false);
    case "booking_rescheduled":
      return layout("Your appointment time has changed", ["Your appointment has been moved to the time below. If this does not suit you, please contact the clinic."], ctx, true);
    case "clinic_new_booking":
      return layout("New appointment request", ["A patient has requested an appointment. Open the staff area to confirm it."], { ...ctx, manageUrl: null }, false);
    case "clinic_patient_request":
      return layout(ctx.kind === "cancellation" ? "Patient asked to cancel" : "Patient asked to reschedule", ["A patient has made a request on this booking. Open the appointment in the staff area to action it."], { ...ctx, manageUrl: null }, false);
    default:
      return null;
  }
}

export const manageUrlFor = (reference: string, token: string) => `${siteUrl}/booking/manage?ref=${encodeURIComponent(reference)}&token=${encodeURIComponent(token)}`;
