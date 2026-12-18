import type { Metadata } from "next";
import { ServiceCard } from "@/components/site/cards";
import { PageHero, Section } from "@/components/site/section";
import { services } from "@/content/services";

export const metadata: Metadata = {
  title: "Dental Services in Windhoek",
  description: "Dental services in Windhoek, Namibia: check-ups, fillings, whitening, crowns, dentures, braces, clear aligners and implants.",
  alternates: { canonical: "/services" },
};

export default function ServicesPage() {
  return (
    <>
      <PageHero title="Dental services" intro="Treatments offered at Dental.nam. Contact us to discuss what is right for you." />
      <Section>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{services.map((s) => <ServiceCard key={s.slug} service={s} as="h2" />)}</div>
      </Section>
    </>
  );
}
