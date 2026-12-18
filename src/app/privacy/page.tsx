import type { Metadata } from "next";
import { PageHero, Section } from "@/components/site/section";

export const metadata: Metadata = { title: "Privacy Notice", alternates: { canonical: "/privacy" }, robots: { index: false } };

export default function PrivacyPage() {
  return (
    <>
      <PageHero title="Privacy notice" />
      <Section>
        <div className="glass max-w-2xl space-y-4 rounded-3xl p-8 text-navy-700">
          <p><strong>Draft — requires legal review before launch.</strong></p>
          <p>This website does not currently collect personal information. When online booking is enabled, this notice will describe what is collected (name, phone, email, contact preference, optional note), why, how long it is kept, who can access it and how to request access or deletion.</p>
          <p>Compliance with Namibian data-protection requirements must be verified by a qualified professional.</p>
        </div>
      </Section>
    </>
  );
}
