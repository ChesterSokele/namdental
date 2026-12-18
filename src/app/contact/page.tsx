import type { Metadata } from "next";
import { ContactBlock } from "@/components/site/contact-block";
import { PageHero, Section } from "@/components/site/section";

export const metadata: Metadata = { title: "Contact Us", description: "Contact Dental.nam at 22 Wecke Street, Windhoek, behind Wernhil Mall.", alternates: { canonical: "/contact" } };

export default function ContactPage() {
  return (
    <>
      <PageHero title="Contact us" intro="Visit, call or message us on WhatsApp." />
      <Section><ContactBlock /></Section>
    </>
  );
}
