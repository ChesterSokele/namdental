import Image from "next/image";
import { Smile } from "lucide-react";
import { cn } from "@/lib/utils";

/** Renders the supplied photo, or a clearly-labelled placeholder until one is provided. */
export function ClinicImage({ src, alt, className, priority }: { src?: string; alt: string; className?: string; priority?: boolean }) {
  if (src) {
    return (
      <div className={cn("relative overflow-hidden", className)}>
        <Image src={src} alt={alt} fill sizes="(min-width:1024px) 40vw, 100vw" className="object-cover" priority={priority} />
      </div>
    );
  }
  return (
    <div
      role="img"
      aria-label={`${alt} (photo to be supplied)`}
      className={cn("relative flex items-center justify-center overflow-hidden bg-gradient-to-br from-brand-100 via-white to-brand-200", className)}
    >
      <Smile aria-hidden className="size-1/4 max-w-20 text-brand-700/40" />
      <span className="absolute bottom-3 left-3 rounded-full bg-white/80 px-3 py-1 text-xs text-navy-700">Photo placeholder</span>
    </div>
  );
}
