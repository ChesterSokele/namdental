import type { Metadata } from "next";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { PageHero, Section } from "@/components/site/section";
import { faqs } from "@/content/faq";

export const metadata: Metadata = { title: "Frequently Asked Questions", description: "Answers to common questions about visiting Dental.nam in Windhoek.", alternates: { canonical: "/faq" } };

export default function FaqPage() {
  return (
    <>
      <PageHero title="Frequently asked questions" intro="General information about visiting the clinic. For clinical questions, please speak to the dentist." />
      <Section>
        <Accordion type="single" collapsible className="space-y-3">
          {faqs.map((f, i) => (
            <AccordionItem key={f.q} value={`q${i}`}>
              <AccordionTrigger level="h2">{f.q}</AccordionTrigger>
              <AccordionContent>{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Section>
    </>
  );
}
