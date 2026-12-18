import Link from "next/link";
import { Card, Flash, PageTitle, Pager, btnCls, btnOutlineCls, inputCls } from "@/components/admin/ui";
import { searchPatients } from "@/server/admin/patients";
import { requirePermission } from "@/server/auth/session";

export const metadata = { title: "Patients" };

export default async function PatientsPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; ok?: string; err?: string }> }) {
  await requirePermission("patients:view");
  const sp = await searchParams;
  const page = Number(sp.page) || 1;
  const { rows, total, pages } = await searchPatients(sp.q, page);
  return (
    <>
      <PageTitle title="Patients"><Link className={btnCls} href="/admin/patients/new">Register patient</Link></PageTitle>
      <Flash ok={sp.ok} err={sp.err} />
      <Card className="mb-5">
        <form method="get" className="flex flex-wrap items-end gap-3">
          <label className="min-w-64 flex-1"><span className="mb-1 block text-sm font-semibold">Search by name, phone, email or patient ID</span><input name="q" defaultValue={sp.q} className={inputCls} /></label>
          <button className={btnCls}>Search</button><Link className={btnOutlineCls} href="/admin/patients">Reset</Link>
        </form>
      </Card>
      <p className="mb-3 text-sm text-navy-700">{total} patient{total === 1 ? "" : "s"}</p>
      {rows.length === 0 ? <Card><p className="text-navy-700">No patients found.</p></Card> : (
        <>
          <div className="glass overflow-x-auto rounded-3xl">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-navy-900/10 text-navy-700"><tr><th className="p-3">ID</th><th className="p-3">Name</th><th className="p-3">Telephone</th><th className="p-3">Visits</th><th className="p-3">Upcoming</th></tr></thead>
              <tbody>{rows.map((p) => (
                <tr key={p.id} className="border-b border-navy-900/5 last:border-0">
                  <td className="p-3 font-mono text-xs">{p.patient_number}</td>
                  <td className="p-3"><Link className="font-semibold text-brand-700 underline" href={`/admin/patients/${p.id}`}>{p.full_name}</Link></td>
                  <td className="p-3">{p.phone}</td><td className="p-3">{p.total}</td><td className="p-3">{p.upcoming}</td>
                </tr>))}</tbody>
            </table>
          </div>
          <Pager page={page} pages={pages} params={{ q: sp.q }} base="/admin/patients" />
        </>
      )}
    </>
  );
}
