import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Bell, CalendarDays, ClipboardList, LayoutDashboard, ScrollText, Settings, Users, UserCog } from "lucide-react";
import { can, roleLabel } from "@/server/auth/permissions";
import { getCurrentStaff, logout } from "@/server/auth/session";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: { default: "Staff area", template: "%s | Staff area" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

async function logoutAction() {
  "use server";
  await logout();
  redirect("/admin/login");
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const staff = await getCurrentStaff();
  // Signed-out visitors get the bare page (the login form). Every other page enforces auth itself.
  if (!staff) return <main className="mx-auto max-w-6xl px-5 py-10">{children}</main>;

  const nav = [
    { href: "/admin", label: "Overview", icon: LayoutDashboard, show: true },
    { href: "/admin/appointments", label: "Appointments", icon: ClipboardList, show: can(staff.role, "appointments:manage_all") || can(staff.role, "appointments:own") },
    { href: "/admin/calendar", label: "Calendar", icon: CalendarDays, show: can(staff.role, "appointments:manage_all") || can(staff.role, "appointments:own") },
    { href: "/admin/patients", label: "Patients", icon: Users, show: can(staff.role, "patients:view") },
    { href: "/admin/staff", label: "Staff", icon: UserCog, show: can(staff.role, "staff:manage") },
    { href: "/admin/settings", label: "Settings", icon: Settings, show: can(staff.role, "settings:manage") },
    { href: "/admin/notifications", label: "Notifications", icon: Bell, show: can(staff.role, "settings:manage") },
    { href: "/admin/audit", label: "Audit log", icon: ScrollText, show: can(staff.role, "audit:view") },
  ].filter((n) => n.show);

  return (
    <div className="min-h-screen lg:flex">
      <aside className="glass z-30 border-b lg:sticky lg:top-0 border-white/60 lg:h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-3 px-4 py-3 lg:flex-col lg:items-start lg:gap-6 lg:px-5 lg:py-6">
          <Link href="/admin" aria-label="Staff dashboard home"><Image src="/logo.png" alt="Dental.nam" width={1432} height={1134} className="h-10 w-auto mix-blend-multiply lg:h-20" /></Link>
          <div className="text-right text-sm lg:text-left">
            <p className="font-semibold">{staff.fullName}</p>
            <p className="capitalize text-navy-700">{roleLabel(staff.role)}</p>
          </div>
        </div>
        <nav aria-label="Staff" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:px-3 lg:pb-0">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium hover:bg-brand-100 lg:rounded-2xl">
              <n.icon aria-hidden className="size-4 text-brand-700" />{n.label}
            </Link>
          ))}
          <form action={logoutAction} className="lg:mt-6"><button type="submit" className="flex shrink-0 items-center rounded-full px-4 py-2.5 text-sm font-medium text-danger hover:bg-red-50 lg:rounded-2xl">Sign out</button></form>
        </nav>
      </aside>
      <main id="main" className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-10">{children}</main>
    </div>
  );
}
