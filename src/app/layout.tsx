import type { Metadata, Viewport } from "next";
import "./globals.css";
import { clinic, siteUrl } from "@/content/clinic";
import { Footer } from "@/components/site/footer";
import { MotionProvider } from "@/components/site/motion";
import { Nav } from "@/components/site/nav";

export const viewport: Viewport = { themeColor: "#0369a1", width: "device-width", initialScale: 1 };

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: `${clinic.name} | Dental Clinic in Windhoek, Namibia`, template: `%s | ${clinic.name}` },
  description: `${clinic.name} is a dental clinic in Windhoek, Namibia, behind Wernhil Mall. Check-ups, cleanings, fillings, whitening, braces, implants and more. Book an appointment.`,
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: clinic.name, locale: "en_NA", url: "/" },
};

// Only verified-source facts. No ratings or reviews.
const jsonLd = {
  "@context": "https://schema.org",
  "@type": "Dentist",
  name: clinic.name,
  alternateName: clinic.alternateName,
  url: siteUrl,
  telephone: clinic.phones.bookings[0].tel,
  address: {
    "@type": "PostalAddress",
    streetAddress: clinic.address.street,
    addressLocality: clinic.address.locality,
    addressCountry: clinic.address.countryCode,
  },
  openingHoursSpecification: [
    { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], opens: "08:00", closes: "17:00" },
    { "@type": "OpeningHoursSpecification", dayOfWeek: "Saturday", opens: "09:30", closes: "14:00" },
  ],
  sameAs: [clinic.social.facebook, clinic.social.instagram],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-white focus:px-4 focus:py-2">Skip to content</a>
        <MotionProvider>
          <Nav name={clinic.name} />
          <main id="main">{children}</main>
          <Footer />
        </MotionProvider>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      </body>
    </html>
  );
}
