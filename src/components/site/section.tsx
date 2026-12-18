import { Reveal } from "./motion";
import { cn } from "@/lib/utils";

export function Section({ id, children, className }: { id?: string; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={cn("mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-24", className)}>
      {children}
    </section>
  );
}

export function SectionHeading({ eyebrow, title, intro, center }: { eyebrow?: string; title: string; intro?: string; center?: boolean }) {
  return (
    <Reveal className={cn("mb-10 max-w-2xl", center && "mx-auto text-center")}>
      {eyebrow && <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-brand-700">{eyebrow}</p>}
      <h2 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">{title}</h2>
      {intro && <p className="mt-4 text-lg leading-relaxed text-navy-700">{intro}</p>}
    </Reveal>
  );
}

export function PageHero({ title, intro }: { title: string; intro?: string }) {
  return (
    <div className="mx-auto max-w-6xl px-5 pb-4 pt-32 sm:px-8 sm:pt-40">
      <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-5xl">{title}</h1>
      {intro && <p className="mt-4 max-w-2xl text-lg text-navy-700">{intro}</p>}
    </div>
  );
}
