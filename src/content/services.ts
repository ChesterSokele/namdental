/**
 * Service list extracted from the clinic's public listing. Titles are real;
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
  { slug: "check-ups-and-cleanings", title: "Check-ups & Cleanings", summary: "Routine examinations and professional cleaning visits." },
  { slug: "fillings", title: "Fillings", summary: "Restorative fillings to repair teeth." },
  { slug: "childrens-dentistry", title: "Children's Visits", summary: "Dental visits designed for younger patients." },
  { slug: "teeth-whitening", title: "Teeth Whitening", summary: "Cosmetic whitening to brighten your smile." },
  { slug: "inlays-and-onlays", title: "Inlays & Onlays", summary: "Custom-made restorations for damaged teeth." },
  { slug: "crowns-and-bridges", title: "Crowns & Bridges", summary: "Restorations that cover or replace teeth." },
  { slug: "dentures", title: "Dentures", summary: "Removable replacements for missing teeth." },
  { slug: "braces", title: "Braces", summary: "Orthodontic treatment to align teeth." },
  { slug: "clear-aligners", title: "Clear Aligners", summary: "Removable, discreet orthodontic alignment." },
  { slug: "dental-implants", title: "Dental Implants", summary: "Fixed replacement for missing teeth." },
  { slug: "intraoral-scanning", title: "Intraoral Scanning", summary: "Digital scans of your teeth, in place of traditional impressions." },
];

export const getService = (slug: string) => services.find((s) => s.slug === slug);
