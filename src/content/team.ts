/** Only supplied facts. Qualifications/bio stay null until the clinic provides them. */
export type TeamMember = {
  slug: string; name: string; title: string; qualifications: string | null;
  bio: string | null; practiceAreas: string[]; photo?: string; photoAlt?: string;
};

export const team: TeamMember[] = [
  { slug: "m-u-kayone", name: "M.U. Kayone", title: "Dentist (DDS)", qualifications: null, bio: null, practiceAreas: [], photo: "/images/clinic/dr-kayone.webp", photoAlt: "Dr M. Kayone at work in the clinic" },
];
