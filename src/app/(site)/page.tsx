import Link from "next/link";
import { CalendarCheck, HeartHandshake, MapPin, ScanLine, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ServiceCard, TeamCard } from "@/components/site/cards";
import { CountUp, Reveal } from "@/components/site/motion";
import { ClinicImage } from "@/components/site/placeholder-image";
import { Section, SectionHeading } from "@/components/site/section";
import { clinic } from "@/content/clinic";
import { services } from "@/content/services";
import { team } from "@/content/team";
import { ContactBlock } from "@/components/site/contact-block";

const reasons = [
  { icon: MapPin, title: "Central Windhoek location", text: "Right behind Wernhil Mall with accessible parking." },
  { icon: ScanLine, title: "Modern technology", text: "Intraoral scanning is among our services." },
  { icon: HeartHandshake, title: "For the whole family", text: "Services include children's visits." },
  { icon: ShieldCheck, title: "Clear, simple booking", text: "Request a time online or reach us by phone or WhatsApp." },
];

export default function HomePage() {
  const stats = [
    { value: services.length, label: "Services listed" },
    { value: clinic.daysOpenPerWeek, label: "Days a week (to be confirmed)" },
    { value: clinic.phones.bookings.length + 1, label: "Phone lines, incl. emergencies" },
  ];
  return (
    <>
      <div className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute -left-32 top-10 size-96 animate-float rounded-full bg-brand-300/40 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -right-24 top-64 size-80 animate-float rounded-full bg-brand-200/60 blur-3xl [animation-delay:-4s]" />
        <section className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-36 sm:px-8 lg:grid-cols-2 lg:pt-44">
          <Reveal>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full glass px-4 py-1.5 text-sm font-medium text-brand-700">
              <Sparkles aria-hidden className="size-4" /> {clinic.tagline}
            </p>
            <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-6xl">Dental care in the heart of Windhoek.</h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-navy-700">
              {clinic.name} welcomes patients at Wecke Street, behind Wernhil Mall. From routine check-ups to cosmetic and restorative treatment, book your visit in a few simple steps.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg"><Link href="/book"><CalendarCheck aria-hidden className="size-5" />Book an Appointment</Link></Button>
              <Button asChild size="lg" variant="secondary"><Link href="/services">Explore Our Services</Link></Button>
            </div>
          </Reveal>
          <Reveal delay={0.15}>
            <div className="glass rounded-[2rem] p-3">
              <ClinicImage src="/images/clinic/waiting-room.webp" alt="The bright reception and waiting area at Dental.nam" className="aspect-[5/4] rounded-[1.5rem]" priority />
            </div>
          </Reveal>
        </section>
      </div>

      <Section>
        <div className="glass grid gap-6 rounded-3xl p-8 sm:grid-cols-3">
          {stats.map((s) => (
            <div key={s.label} className="text-center">
              <p className="text-5xl font-bold text-brand-700"><CountUp to={s.value} /></p>
              <p className="mt-1 text-navy-700">{s.label}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section>
        <SectionHeading eyebrow="Welcome" title={`Meet ${clinic.name}`} intro="A Windhoek dental practice focused on comfortable, professional care. Our full introduction will be added once the clinic supplies it." />
      </Section>

      <Section id="services">
        <SectionHeading eyebrow="Services" title="Dental services" intro="Treatments offered at the clinic. Contact us to discuss what is right for you." />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {services.slice(0, 6).map((s) => <ServiceCard key={s.slug} service={s} />)}
        </div>
        <div className="mt-8"><Button asChild variant="outline"><Link href="/services">View all services</Link></Button></div>
      </Section>

      <Section>
        <SectionHeading eyebrow="Why choose us" title="Care that is easy to access" />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {reasons.map((r, i) => (
            <Reveal key={r.title} delay={i * 0.08}>
              <div className="glass h-full rounded-3xl p-6">
                <r.icon aria-hidden className="size-8 text-brand-700" />
                <h3 className="mt-4 font-semibold">{r.title}</h3>
                <p className="mt-2 text-navy-700">{r.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </Section>

      <Section>
        <SectionHeading eyebrow="Our team" title="Meet the dental team" />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{team.map((t) => <TeamCard key={t.slug} member={t} />)}</div>
      </Section>

      <Section>
        <Reveal>
          <div className="rounded-[2rem] bg-gradient-to-br from-navy-900 to-brand-700 p-10 text-center text-white sm:p-16">
            <h2 className="text-3xl font-bold text-balance sm:text-4xl">Ready to book your visit?</h2>
            <p className="mx-auto mt-4 max-w-xl text-white/85">Appointments are recommended. Choose a service and send your request.</p>
            <Button asChild size="lg" variant="secondary" className="mt-8"><Link href="/book">Book an Appointment</Link></Button>
          </div>
        </Reveal>
      </Section>

      <Section>
        <SectionHeading eyebrow="Visit us" title="Location & contact" />
        <ContactBlock />
      </Section>
    </>
  );
}
