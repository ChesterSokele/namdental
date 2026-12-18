"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, m } from "motion/react";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const links = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/services", label: "Services" },
  { href: "/team", label: "Our Team" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact" },
];

export function Nav({ name }: { name: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <header className="fixed inset-x-0 top-3 z-50 px-3 sm:px-6">
      <nav aria-label="Main" className="glass mx-auto flex max-w-6xl items-center justify-between rounded-full px-4 py-2 sm:px-6">
        <Link href="/" aria-label={`${name} home`} className="flex items-center"><Image src="/logo.png" alt={name} width={1432} height={1134} priority className="h-11 w-auto mix-blend-multiply" /></Link>
        <ul className="hidden items-center gap-1 lg:flex">
          {links.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={pathname === l.href ? "page" : undefined}
                className={cn("rounded-full px-4 py-2 text-sm font-medium transition-colors hover:bg-brand-100", pathname === l.href && "bg-brand-100 text-brand-700")}
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2">
          <Button asChild size="sm" className="hidden sm:inline-flex"><Link href="/book">Book an Appointment</Link></Button>
          <button
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-full hover:bg-brand-100 lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X aria-hidden /> : <Menu aria-hidden />}
          </button>
        </div>
      </nav>
      <AnimatePresence>
        {open && (
          <m.div
            id="mobile-menu"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="glass mx-auto mt-2 max-w-6xl rounded-3xl !bg-white/95 p-4 lg:hidden"
          >
            <ul className="grid gap-1">
              {links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="block rounded-2xl px-4 py-3 text-base font-medium hover:bg-brand-100">{l.label}</Link>
                </li>
              ))}
              <li className="pt-2"><Button asChild className="w-full"><Link href="/book">Book an Appointment</Link></Button></li>
            </ul>
          </m.div>
        )}
      </AnimatePresence>
    </header>
  );
}
