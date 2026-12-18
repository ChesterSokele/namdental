/**
 * Central clinic content. EVERYTHING here is editable and, until the clinic
 * confirms it, UNVERIFIED (sourced from public listings supplied in the brief).
 * Phase 3 moves these defaults into the database `settings` table.
 */
export const clinic = {
  verified: false,
  name: "Dental.nam",
  alternateName: "M.U. Kayone Dental Practice", // legal/trading name to be confirmed
  tagline: "Committed to Dental Excellence", // taken from the clinic's Facebook page
  address: {
    street: "ERF 2600, Wecke Street",
    locality: "Windhoek",
    country: "Namibia",
    countryCode: "NA",
    landmark: "Behind Wernhil Mall",
  },
  phones: {
    bookings: [
      { label: "Bookings", display: "+264 81 838 9990", tel: "+264818389990" },
      { label: "Bookings", display: "+264 85 775 5768", tel: "+264857755768" },
    ],
    whatsapp: { display: "+264 85 775 5768", number: "264857755768" },
    emergency: { display: "+264 81 733 3868", tel: "+264817333868" },
  },
  email: "muk6004000@gmail.com", // from the clinic's Instagram post
  /** Instagram Q&A says "Monday–Saturday"; Saturday hours from Facebook. Clinic to confirm. */
  hours: [
    { days: "Monday – Friday", time: "08:00 – 17:00" },
    { days: "Saturday", time: "09:30 – 14:00" },
    { days: "Sunday", time: "Closed (to be confirmed)" },
  ],
  daysOpenPerWeek: 6,
  timezone: "Africa/Windhoek",
  social: {
    facebook: "https://www.facebook.com/people/Dentalnam/61562334957386/",
    instagram: "https://www.instagram.com/dental.nam/",
  },
  payments: "Credit and debit cards; PSEMAS accepted (per Instagram Q&A, to be confirmed)",
  amenities: ["Wheelchair-accessible parking", "Restroom"],
  mapsQuery: "Wecke Street, Windhoek, Namibia (behind Wernhil Mall)",
} as const;

export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
