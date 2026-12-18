import { Clock, Mail, MapPin, MessageCircle, Phone, Siren } from "lucide-react";
import { clinic } from "@/content/clinic";
import { Button } from "@/components/ui/button";

const mapSrc = `https://maps.google.com/maps?q=${encodeURIComponent(clinic.mapsQuery)}&output=embed`;

export function ContactBlock() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="glass space-y-5 rounded-3xl p-6 sm:p-8">
        <Row icon={MapPin} title="Address">{clinic.address.street}, {clinic.address.locality}, {clinic.address.country}<br />{clinic.address.landmark}</Row>
        <Row icon={Phone} title="Bookings">
          {clinic.phones.bookings.map((p) => <a key={p.tel} className="block font-medium text-brand-700 hover:underline" href={`tel:${p.tel}`}>{p.display}</a>)}
        </Row>
        <Row icon={Siren} title="Dental emergencies">
          <a className="font-medium text-danger hover:underline" href={`tel:${clinic.phones.emergency.tel}`}>{clinic.phones.emergency.display}</a>
        </Row>
        <Row icon={Mail} title="Email">{clinic.email ?? "Email address to be confirmed."}</Row>
        <Row icon={Clock} title="Opening hours (please confirm before visiting)">
          {clinic.hours.map((h) => <span key={h.days} className="block">{h.days}: {h.time}</span>)}
        </Row>
        <Button asChild className="w-full sm:w-auto">
          <a href={`https://wa.me/${clinic.phones.whatsapp.number}`} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden className="size-5" />Chat on WhatsApp<span className="sr-only"> (opens in a new tab)</span></a>
        </Button>
      </div>
      <div className="glass min-h-80 overflow-hidden rounded-3xl p-2">
        <iframe title="Map showing Dental.nam, 22 Wecke Street, Windhoek" src={mapSrc} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="h-full min-h-80 w-full rounded-[1.25rem] border-0" />
      </div>
    </div>
  );
}

function Row({ icon: Icon, title, children }: { icon: typeof Mail; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4">
      <Icon aria-hidden className="mt-1 size-5 shrink-0 text-brand-700" />
      <div><p className="font-semibold">{title}</p><div className="text-navy-700">{children}</div></div>
    </div>
  );
}
