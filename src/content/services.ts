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
  imageAlt?: string;
};

export const services: Service[] = [
  { slug: "general-dentistry", title: "General Dentistry", summary: "Check-ups, fillings and treatments to keep your teeth healthy.", image: "/images/stock/dental-chair.webp", imageAlt: "A modern dental treatment chair and light in a bright surgery" },
  { slug: "teeth-cleaning", title: "Teeth Cleaning", summary: "Professional cleaning (scaling and polishing) to remove plaque, tartar and stains.", image: "/images/clinic/treatment-room.webp", imageAlt: "A patient reclined in the chair with the dentist behind her at the clinic" },
  { slug: "teeth-whitening", title: "Teeth Whitening", summary: "Professional whitening for a brighter, more confident smile.", image: "/images/clinic/dentist-and-patient.webp", imageAlt: "A dentist and a smiling patient wearing protective glasses" },
  { slug: "root-canal-treatment", title: "Root Canal Treatment", summary: "Treatment to help save your natural tooth.", image: "/images/stock/endodontic-files.webp", imageAlt: "Rotary endodontic files used in root canal treatment" },
  { slug: "tooth-extractions", title: "Tooth Extractions", summary: "Removal of teeth when needed.", image: "/images/clinic/dr-kayone.webp", imageAlt: "Dr M. Kayone carefully treating a patient" },
  { slug: "orthodontics", title: "Orthodontics", summary: "Braces and aligners to straighten teeth and improve your smile. A consultation comes first.", image: "/images/stock/clear-aligner.webp", imageAlt: "A clear orthodontic aligner" },
  { slug: "dental-implants", title: "Dental Implants", summary: "A permanent solution to replace missing teeth.", image: "/images/stock/implant-bridge-model.webp", imageAlt: "Model of a dental bridge supported by implants" },
  { slug: "crowns-and-bridges", title: "Crowns & Bridges", summary: "Restore damaged or missing teeth for a natural look.", image: "/images/stock/dental-crown-cap.webp", imageAlt: "A dental crown and bridge framework" },
  { slug: "dentures", title: "Dentures", summary: "Artificial teeth to replace missing teeth.", image: "/images/clinic/waiting-room.webp", imageAlt: "The bright reception and waiting area at the clinic" },
  { slug: "childrens-dentistry", title: "Children's Dentistry", summary: "Gentle and caring dental care for your little ones.", image: "/images/stock/paediatric-clinic.webp", imageAlt: "A child receiving a dental check-up from a dentist" },
  { slug: "teeth-jewelry", title: "Teeth Jewelry", summary: "Decorative tooth jewelry.", image: "/images/clinic/care-team.webp", imageAlt: "Clinic team members smiling with a patient in the treatment room" },
  { slug: "inlays-and-onlays", title: "Inlays & Onlays", summary: "Custom-made restorations for damaged teeth.", image: "/images/stock/cerec-design-screen.webp", imageAlt: "Digital design of a tooth restoration on screen" },
  { slug: "intraoral-scanning", title: "Intraoral Scanning", summary: "Digital scans of your teeth in place of traditional impressions.", image: "/images/stock/dental-explorer.webp", imageAlt: "A dental examination instrument" },
];

export const getService = (slug: string) => services.find((s) => s.slug === slug);
