import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Service } from "@/content/services";
import type { TeamMember } from "@/content/team";
import { Button } from "@/components/ui/button";
import { ClinicImage } from "./placeholder-image";
import { HoverLift } from "./motion";

export function ServiceCard({ service, as: H = "h3" }: { service: Service; as?: "h2" | "h3" }) {
  return (
    <HoverLift className="h-full">
      <article className="glass flex h-full flex-col overflow-hidden rounded-3xl">
        <ClinicImage src={service.image} alt={service.imageAlt ?? service.title} className="aspect-[16/10]" />
        <div className="flex flex-1 flex-col p-6">
          <H className="text-xl font-semibold">{service.title}</H>
          <p className="mt-2 flex-1 text-navy-700">{service.summary}</p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button asChild size="sm"><Link href={`/book?service=${service.slug}`}>Book Appointment</Link></Button>
            <Link href={`/services/${service.slug}`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
              Learn more <ArrowRight aria-hidden className="size-4" /><span className="sr-only"> about {service.title}</span>
            </Link>
          </div>
        </div>
      </article>
    </HoverLift>
  );
}

export function TeamCard({ member, as: H = "h3" }: { member: TeamMember; as?: "h2" | "h3" }) {
  return (
    <article className="glass overflow-hidden rounded-3xl">
      <ClinicImage src={member.photo} alt={member.photoAlt ?? member.name} className="aspect-[4/3] [&_img]:object-[50%_25%]" />
      <div className="p-6">
        <H className="text-xl font-semibold">{member.name}</H>
        <p className="text-brand-700">{member.title}</p>
        <dl className="mt-4 space-y-2 text-sm text-navy-700">
          <div><dt className="font-semibold text-navy-900">Qualifications</dt><dd>{member.qualifications ?? "To be provided by the clinic."}</dd></div>
          <div><dt className="font-semibold text-navy-900">About</dt><dd>{member.bio ?? "Profile coming soon."}</dd></div>
          {member.practiceAreas.length > 0 && (
            <div><dt className="font-semibold text-navy-900">Areas of practice</dt><dd>{member.practiceAreas.join(", ")}</dd></div>
          )}
        </dl>
      </div>
    </article>
  );
}
