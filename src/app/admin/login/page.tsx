import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PageHero, Section } from "@/components/site/section";
import { getCurrentStaff, login } from "@/server/auth/session";

export const dynamic = "force-dynamic";

async function loginAction(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? ""), password = String(formData.get("password") ?? "");
  const r = await login(email, password);
  redirect(r.ok ? "/admin" : `/admin/login?error=${encodeURIComponent(r.error)}`);
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getCurrentStaff()) redirect("/admin");
  const { error } = await searchParams;
  return (
    <>
      <PageHero title="Staff sign in" />
      <Section className="pt-6">
        <form action={loginAction} className="glass max-w-md space-y-4 rounded-3xl p-8">
          {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-danger">{error}</p>}
          <div><label htmlFor="email" className="mb-1 block font-semibold">Email</label><input id="email" name="email" type="email" autoComplete="username" required className="block h-12 w-full rounded-xl border border-navy-900/20 bg-white px-4" /></div>
          <div><label htmlFor="password" className="mb-1 block font-semibold">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required className="block h-12 w-full rounded-xl border border-navy-900/20 bg-white px-4" /></div>
          <Button type="submit" className="w-full">Sign in</Button>
        </form>
      </Section>
    </>
  );
}
