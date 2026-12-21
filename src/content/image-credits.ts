/**
 * Attribution for third-party images (Wikimedia Commons). Required by the CC BY / CC BY-SA licences.
 * Images were resized, converted to WebP and in one case cropped. Clinic-supplied photos in
 * /images/clinic are the clinic's own and are not listed here.
 */
export type ImageCredit = { file: string; title: string; author: string; license: string; licenseUrl: string; source: string };

const cc = {
  cc0: ["CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/"],
  by3: ["CC BY 3.0", "https://creativecommons.org/licenses/by/3.0/"],
  bysa3: ["CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0/"],
  bysa4: ["CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/"],
  pd: ["Public domain", "https://commons.wikimedia.org/wiki/Commons:Licensing"],
} as const;
const f = (n: string) => `https://commons.wikimedia.org/wiki/File:${n}`;

export const imageCredits: ImageCredit[] = [
  { file: "dental-chair.webp", title: "Dentist (Unsplash)", author: "Daniel Frank (fr3nks)", license: cc.cc0[0], licenseUrl: cc.cc0[1], source: f("Dentist_(Unsplash).jpg") },
  { file: "endodontic-files.webp", title: "Rotary files (cropped)", author: "Shaimaa Abdellatif", license: cc.bysa4[0], licenseUrl: cc.bysa4[1], source: f("Rotary_files.jpg") },
  { file: "implant-bridge-model.webp", title: "Implant retained bridge model", author: "Ian Furst", license: cc.bysa3[0], licenseUrl: cc.bysa3[1], source: f("Implant_retained_bridge_model.jpg") },
  { file: "clear-aligner.webp", title: "Aligner on Table v2 (2)", author: "ClearCorrect", license: cc.bysa3[0], licenseUrl: cc.bysa3[1], source: f("Aligner_on_Table_v2_(2).jpg") },
  { file: "dental-crown-cap.webp", title: "3-D Printed Dental Cap", author: "U.S. Food and Drug Administration", license: cc.pd[0], licenseUrl: cc.pd[1], source: f("3-D_Printed_Dental_Cap_(5172)_(18466043146).jpg") },
  { file: "paediatric-clinic.webp", title: "Pediatric Dentistry Clinic at the UCLA Venice Dental Center", author: "UCLA School of Dentistry", license: cc.by3[0], licenseUrl: cc.by3[1], source: f("Pediatric_Dentistry_Clinic_at_the_UCLA_Venice_Dental_Center.jpg") },
  { file: "cerec-design-screen.webp", title: "CEREC-krona", author: "Wikimedia Commons contributor (see source page)", license: cc.bysa3[0], licenseUrl: cc.bysa3[1], source: f("CEREC-krona.jpg") },
  { file: "dental-explorer.webp", title: "Dental Explorer 11-12", author: "Toothscraper", license: cc.bysa4[0], licenseUrl: cc.bysa4[1], source: f("Dental_Explorer_11-12.jpg") },
];
