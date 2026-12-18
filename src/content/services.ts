/**
 * Service list from the clinic's own Instagram posts and public listings. Titles are real;
 * descriptions are neutral, claim-free PLACEHOLDERS for the clinic to edit.
 * `image` is optional until clinic photography is supplied (path under /public).
 */
export type Service = {
  slug: string;
  title: string;
  summary: string;
  image?: string;
};

export const services: Service[] = [
  { slug: "general-dentistry", title: "General Dentistry", summary: "Check-ups, fillings and treatments to keep your teeth healthy." },
  { slug: "teeth-cleaning", title: "Teeth Cleaning", summary: "Professional cleaning (scaling and polishing) to remove plaque, tartar and stains." },
  { slug: "teeth-whitening", title: "Teeth Whitening", summary: "Professional whitening for a brighter, more confident smile." },
  { slug: "root-canal-treatment", title: "Root Canal Treatment", summary: "Treatment to help save your natural tooth." },
  { slug: "tooth-extractions", title: "Tooth Extractions", summary: "Removal of teeth when needed." },
  { slug: "orthodontics", title: "Orthodontics", summary: "Braces and aligners to straighten teeth and improve your smile. A consultation comes first." },
  { slug: "dental-implants", title: "Dental Implants", summary: "A permanent solution to replace missing teeth." },
  { slug: "crowns-and-bridges", title: "Crowns & Bridges", summary: "Restore damaged or missing teeth for a natural look." },
  { slug: "dentures", title: "Dentures", summary: "Artificial teeth to replace missing teeth." },
  { slug: "childrens-dentistry", title: "Children's Dentistry", summary: "Gentle and caring dental care for your little ones." },
  { slug: "teeth-jewelry", title: "Teeth Jewelry", summary: "Decorative tooth jewelry." },
  { slug: "inlays-and-onlays", title: "Inlays & Onlays", summary: "Custom-made restorations for damaged teeth." },
  { slug: "intraoral-scanning", title: "Intraoral Scanning", summary: "Digital scans of your teeth in place of traditional impressions." },
];

export const getService = (slug: string) => services.find((s) => s.slug === slug);
