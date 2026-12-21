import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ClinicImage } from "@/components/site/placeholder-image";
import { PageHero, Section } from "@/components/site/section";
import { getService, services } from "@/content/services";

export const dynamicParams = false;
export const generateStaticParams = () => services.map((s) => ({ slug: s.slug }));

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = getService((await params).slug);
  if (!s) return {};
  return { title: `${s.title} in Windhoek`, description: s.summary, alternates: { canonical: `/services/${s.slug}` } };
}

export default async function ServicePage({ params }: Props) {
  const s = getService((await params).slug);
  if (!s) notFound();
  return (
    <>
      <PageHero title={s.title} intro={s.summary} />
      <Section>
        <div className="grid items-start gap-10 lg:grid-cols-2">
          <ClinicImage src={s.image} alt={s.imageAlt ?? s.title} className="aspect-[4/3] rounded-3xl" />
          <div>
            <p className="leading-relaxed text-navy-700">[Editable placeholder] Detailed information about {s.title.toLowerCase()} will be added by the clinic. Speak to the dentist about whether this treatment is suitable for you.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild><Link href={`/book?service=${s.slug}`}>Book Appointment</Link></Button>
              <Button asChild variant="outline"><Link href="/services">All services</Link></Button>
            </div>
          </div>
        </div>
      </Section>
    </>
  );
}
