import type { Metadata } from "next";
import { PageHero, Section } from "@/components/site/section";
import { imageCredits } from "@/content/image-credits";

export const metadata: Metadata = { title: "Photo Credits", alternates: { canonical: "/photo-credits" }, robots: { index: false } };

export default function PhotoCreditsPage() {
  return (
    <>
      <PageHero title="Photo credits" intro="Photographs of the clinic, team and patients are the clinic's own. The images below are used under open licences." />
      <Section>
        <ul className="glass max-w-3xl space-y-4 rounded-3xl p-8 text-navy-700">
          {imageCredits.map((c) => (
            <li key={c.file}>
              <a className="font-semibold text-brand-700 underline" href={c.source} rel="noopener noreferrer" target="_blank">{c.title}</a>
              {" "}by {c.author} — <a className="underline" href={c.licenseUrl} rel="noopener noreferrer" target="_blank">{c.license}</a>. Resized and compressed.
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
