import type { Metadata } from "next";
import { MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHero, Section } from "@/components/site/section";
import { clinic } from "@/content/clinic";

export const metadata: Metadata = { title: "Book an Appointment", description: "Book a dental appointment at Dental.nam in Windhoek.", alternates: { canonical: "/book" } };

// Phase 3 replaces this with the live booking wizard. Until then, patients are
// pointed to the real phone and WhatsApp channels — no fake form.
export default function BookPage() {
  return (
    <>
      <PageHero title="Book an appointment" intro="Online booking is being finalised. In the meantime, please reach the clinic directly." />
      <Section>
        <div className="glass max-w-xl space-y-4 rounded-3xl p-8">
          {clinic.phones.bookings.map((p) => (
            <Button key={p.tel} asChild variant="outline" className="w-full"><a href={`tel:${p.tel}`}><Phone aria-hidden className="size-5" />Call {p.display}</a></Button>
          ))}
          <Button asChild className="w-full">
            <a href={`https://wa.me/${clinic.phones.whatsapp.number}`} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden className="size-5" />WhatsApp {clinic.phones.whatsapp.display}</a>
          </Button>
        </div>
      </Section>
    </>
  );
}
