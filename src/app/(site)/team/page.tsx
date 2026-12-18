import type { Metadata } from "next";
import { TeamCard } from "@/components/site/cards";
import { PageHero, Section } from "@/components/site/section";
import { team } from "@/content/team";

export const metadata: Metadata = { title: "Our Dental Team", description: "Meet the dental team at Dental.nam in Windhoek.", alternates: { canonical: "/team" } };

export default function TeamPage() {
  return (
    <>
      <PageHero title="Our team" intro="The dental professionals at Dental.nam." />
      <Section><div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{team.map((t) => <TeamCard key={t.slug} member={t} as="h2" />)}</div></Section>
    </>
  );
}
