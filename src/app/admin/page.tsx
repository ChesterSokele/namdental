import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PageHero, Section } from "@/components/site/section";
import { logout, requireRole } from "@/server/auth/session";
import { query } from "@/server/db/pool";

export const dynamic = "force-dynamic";

async function logoutAction() {
  "use server";
  await logout();
  redirect("/admin/login");
}

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const staff = await requireRole(); // any signed-in role; Phase 4 adds per-section role checks
  const { denied } = await searchParams;
  const counts = await query<{ status: string; n: number }>("SELECT status, count(*)::int n FROM appointments GROUP BY status");
  const by = Object.fromEntries(counts.rows.map((r) => [r.status, r.n]));
  return (
    <>
      <PageHero title="Staff dashboard" intro={`Signed in as ${staff.fullName} (${staff.role.replace("_", " ")}).`} />
      <Section className="pt-6">
        {denied && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-danger">You do not have access to that area.</p>}
        <div className="grid gap-4 sm:grid-cols-3">
          {["pending", "confirmed", "completed"].map((s) => <div key={s} className="glass rounded-3xl p-6"><p className="text-4xl font-bold text-brand-700">{by[s] ?? 0}</p><p className="capitalize text-navy-700">{s}</p></div>)}
        </div>
        <form action={logoutAction} className="mt-8"><Button type="submit" variant="outline">Sign out</Button></form>
      </Section>
    </>
  );
}
