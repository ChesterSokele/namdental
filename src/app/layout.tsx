import type { Metadata, Viewport } from "next";
import "./globals.css";
import { clinic, siteUrl } from "@/content/clinic";
import { MotionProvider } from "@/components/site/motion";

export const viewport: Viewport = { themeColor: "#0369a1", width: "device-width", initialScale: 1 };

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: `${clinic.name} | Dental Clinic in Windhoek, Namibia`, template: `%s | ${clinic.name}` },
  description: `${clinic.name} is a dental clinic in Windhoek, Namibia, behind Wernhil Mall. Check-ups, cleanings, fillings, whitening, braces, implants and more. Book an appointment.`,
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: clinic.name, locale: "en_NA", url: "/" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
