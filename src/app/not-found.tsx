import Link from "next/link";
import { Button } from "@/components/ui/button";
import { clinic } from "@/content/clinic";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-sm font-semibold uppercase tracking-widest text-brand-700">404</p>
      <h1 className="text-3xl font-bold">We could not find that page</h1>
      <p className="text-navy-700">The link may be old or mistyped. You can return home or book an appointment, or call {clinic.phones.bookings[0].display}.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild><Link href="/">Go to the homepage</Link></Button>
        <Button asChild variant="outline"><Link href="/book">Book an appointment</Link></Button>
      </div>
    </main>
  );
}
