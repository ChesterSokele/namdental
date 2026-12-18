"use client";
import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export const Accordion = AccordionPrimitive.Root;

export function AccordionItem({ className, ...props }: React.ComponentProps<typeof AccordionPrimitive.Item>) {
  return <AccordionPrimitive.Item className={cn("glass rounded-2xl", className)} {...props} />;
}

export function AccordionTrigger({ className, children, level = "h3", ...props }: React.ComponentProps<typeof AccordionPrimitive.Trigger> & { level?: "h2" | "h3" }) {
  const H = level;
  return (
    <AccordionPrimitive.Header asChild>
      <H className="flex">
      <AccordionPrimitive.Trigger
        className={cn("group flex min-h-14 flex-1 items-center justify-between gap-4 px-6 py-4 text-left font-semibold", className)}
        {...props}
      >
        {children}
        <ChevronDown aria-hidden className="size-5 shrink-0 text-brand-700 transition-transform duration-200 group-data-[state=open]:rotate-180" />
      </AccordionPrimitive.Trigger>
      </H>
    </AccordionPrimitive.Header>
  );
}

export function AccordionContent({ className, children, ...props }: React.ComponentProps<typeof AccordionPrimitive.Content>) {
  return (
    <AccordionPrimitive.Content className="overflow-hidden text-navy-800 data-[state=closed]:animate-[none]" {...props}>
      <div className={cn("px-6 pb-5 leading-relaxed", className)}>{children}</div>
    </AccordionPrimitive.Content>
  );
}
