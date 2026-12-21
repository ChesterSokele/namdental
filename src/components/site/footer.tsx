import Image from "next/image";
import Link from "next/link";
import { clinic } from "@/content/clinic";

export function Footer() {
  return (
    <footer className="mt-12 bg-navy-900 text-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:px-8 md:grid-cols-3">
        <div>
          <Image src="/logo.png" alt={clinic.name} width={1432} height={1134} className="h-24 w-auto rounded-2xl bg-white p-2" />
          <p className="mt-2 text-white/80">{clinic.tagline}</p>
          <p className="mt-4 text-white/80">{clinic.address.street}, {clinic.address.locality}<br />{clinic.address.landmark}</p>
        </div>
        <nav aria-label="Footer">
          <p className="font-semibold">Explore</p>
          <ul className="mt-3 space-y-2 text-white/80">
            {[["/services", "Services"], ["/team", "Our Team"], ["/faq", "FAQ"], ["/contact", "Contact"], ["/book", "Book an Appointment"], ["/privacy", "Privacy Notice"], ["/photo-credits", "Photo Credits"]].map(([h, l]) => (
              <li key={h}><Link className="hover:text-white hover:underline" href={h}>{l}</Link></li>
            ))}
          </ul>
        </nav>
        <div>
          <p className="font-semibold">Contact</p>
          <ul className="mt-3 space-y-2 text-white/80">
            {clinic.phones.bookings.map((p) => <li key={p.tel}><a className="hover:text-white hover:underline" href={`tel:${p.tel}`}>{p.display}</a></li>)}
            <li><a className="hover:text-white hover:underline" href={clinic.social.facebook} rel="noopener noreferrer" target="_blank">Facebook</a></li>
            <li><a className="hover:text-white hover:underline" href={clinic.social.instagram} rel="noopener noreferrer" target="_blank">Instagram</a></li>
          </ul>
        </div>
      </div>
      <p className="border-t border-white/10 py-5 text-center text-sm text-white/70">© {new Date().getFullYear()} {clinic.name}. All rights reserved.</p>
    </footer>
  );
}
