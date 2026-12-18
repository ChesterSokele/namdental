import type { Metadata } from "next";
import { BookingWizard, type WizardData } from "@/components/booking/wizard";
import { Button } from "@/components/ui/button";
import { PageHero, Section } from "@/components/site/section";
import { clinic } from "@/content/clinic";
import { query } from "@/server/db/pool";

export const metadata: Metadata = { title: "Book an Appointment", description: "Book a dental appointment at Dental.nam in Windhoek, Namibia.", alternates: { canonical: "/book" } };
export const dynamic = "force-dynamic";

async function load(): Promise<WizardData | null> {
  try {
    const services = await query<{ id: string; slug: string; title: string; summary: string; duration_minutes: number }>(
      "SELECT id, slug, title, summary, duration_minutes FROM services WHERE active ORDER BY sort_order, title");
    const dentists = await query<{ id: string; full_name: string; title: string }>("SELECT id, full_name, title FROM dentists WHERE bookable ORDER BY full_name");
    const links = await query<{ dentist_id: string; service_id: string }>("SELECT dentist_id, service_id FROM dentist_services");
    return {
      services: services.rows.map((s) => ({ id: s.id, slug: s.slug, title: s.title, summary: s.summary, durationMinutes: s.duration_minutes })),
      dentists: dentists.rows.map((d) => ({ id: d.id, name: d.full_name, title: d.title, serviceIds: links.rows.filter((l) => l.dentist_id === d.id).map((l) => l.service_id) })),
    };
  } catch (e) {
    console.error("book page load failed", (e as Error).message);
    return null;
  }
}

export default async function BookPage({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
  const data = await load();
  const { service } = await searchParams;
  return (
    <>
      <PageHero title="Book an appointment" intro="Choose a service and a time. Your request is confirmed by the clinic." />
      <Section className="pt-6">
        {data && data.services.length > 0 && data.dentists.length > 0 ? (
          <BookingWizard data={data} initialServiceSlug={service} />
        ) : (
          <div role="alert" className="glass max-w-xl space-y-3 rounded-3xl p-8">
            <p className="font-semibold">Online booking is temporarily unavailable.</p>
            <p className="text-navy-700">Please contact the clinic directly:</p>
            {clinic.phones.bookings.map((p) => <Button key={p.tel} asChild variant="outline" className="w-full"><a href={`tel:${p.tel}`}>Call {p.display}</a></Button>)}
            <Button asChild className="w-full"><a href={`https://wa.me/${clinic.phones.whatsapp.number}`} target="_blank" rel="noopener noreferrer">WhatsApp {clinic.phones.whatsapp.display}</a></Button>
          </div>
        )}
      </Section>
    </>
  );
}
