import Link from "next/link";
import { cn } from "@/lib/utils";

export const inputCls = "block h-11 w-full min-w-0 rounded-xl border border-navy-900/20 bg-white px-3 text-base";
export const areaCls = "block w-full rounded-xl border border-navy-900/20 bg-white px-3 py-2 text-base";
export const btnCls = "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-brand-700 px-5 text-sm font-semibold text-white hover:bg-navy-900 disabled:opacity-50";
export const btnOutlineCls = "inline-flex h-11 items-center justify-center gap-2 rounded-full border border-navy-900/20 bg-white px-5 text-sm font-semibold text-navy-900 hover:border-brand-700 hover:text-brand-700";
export const btnDangerCls = "inline-flex h-11 items-center justify-center gap-2 rounded-full border border-danger bg-white px-5 text-sm font-semibold text-danger hover:bg-red-50";

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <section className={cn("glass rounded-3xl p-5 sm:p-6", className)}>{children}</section>;
}

export function PageTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function Flash({ ok, err }: { ok?: string; err?: string }) {
  if (!ok && !err) return null;
  return (
    <p role={err ? "alert" : "status"} className={cn("mb-5 rounded-2xl p-3 text-sm font-medium", err ? "bg-red-50 text-danger" : "bg-green-50 text-success")}>
      {err ?? ok}
    </p>
  );
}

const statusStyles: Record<string, string> = {
  pending: "bg-amber-100 text-amber-900",
  confirmed: "bg-brand-100 text-brand-700",
  completed: "bg-green-100 text-success",
  cancelled: "bg-red-100 text-danger",
  no_show: "bg-slate-200 text-slate-800",
};
export function StatusBadge({ status }: { status: string }) {
  return <span className={cn("inline-block rounded-full px-3 py-1 text-xs font-semibold capitalize", statusStyles[status])}>{status.replace("_", "-")}</span>;
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-navy-700">{hint}</span>}
    </label>
  );
}

export function Pager({ page, pages, params, base }: { page: number; pages: number; params: Record<string, string | undefined>; base: string }) {
  if (pages <= 1) return null;
  const href = (p: number) => {
    const u = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]);
    u.set("page", String(p));
    return `${base}?${u}`;
  };
  return (
    <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm">
      {page > 1 ? <Link className={btnOutlineCls} href={href(page - 1)}>Previous</Link> : <span />}
      <span>Page {page} of {pages}</span>
      {page < pages ? <Link className={btnOutlineCls} href={href(page + 1)}>Next</Link> : <span />}
    </nav>
  );
}

export const fmtDay = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Windhoek", weekday: "short", day: "2-digit", month: "short", year: "numeric" }).format(d);
