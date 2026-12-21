import type { Metadata } from "next";
import { PageHero, Section, SectionHeading } from "@/components/site/section";
import { TeamCard } from "@/components/site/cards";
import { ClinicImage } from "@/components/site/placeholder-image";
import { Reveal } from "@/components/site/motion";
import { team } from "@/content/team";

export const metadata: Metadata = {
  title: "About Us",
  description: "About Dental.nam, a dental clinic in Windhoek, Namibia.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <>
      <PageHero title="About Dental.nam" intro="A dental clinic in Windhoek, committed to dental excellence." />
      <Section>
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <Reveal>
            <h2 className="text-2xl font-bold">Our clinic</h2>
            <p className="mt-4 leading-relaxed text-navy-700">
              [Editable placeholder] The clinic&apos;s introduction, mission and values will appear here once supplied by the clinic.
            </p>
            <h2 className="mt-8 text-2xl font-bold">Patient care philosophy</h2>
            <p className="mt-4 leading-relaxed text-navy-700">[Editable placeholder] Our approach to patient care will be added here.</p>
          </Reveal>
          <ClinicImage src="/images/clinic/care-team.webp" alt="Dental.nam team members with a patient, giving a thumbs-up" className="aspect-[4/3] rounded-3xl" />
        </div>
      </Section>
      <Section>
        <SectionHeading title="Our dental professionals" />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{team.map((t) => <TeamCard key={t.slug} member={t} />)}</div>
      </Section>
    </>
  );
}
