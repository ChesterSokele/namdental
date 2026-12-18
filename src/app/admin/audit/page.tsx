import { Card, PageTitle, Pager } from "@/components/admin/ui";
import { requirePermission } from "@/server/auth/session";
import { query } from "@/server/db/pool";
import { formatDateTime } from "@/lib/time";

export const metadata = { title: "Audit log" };
const PAGE = 50;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requirePermission("audit:view");
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const total = (await query<{ n: number }>("SELECT count(*)::int n FROM audit_logs")).rows[0].n;
  const rows = (await query<{ id: string; created_at: Date; action: string; entity: string; entity_id: string | null; actor_label: string; name: string | null }>(
    `SELECT l.id, l.created_at, l.action, l.entity, l.entity_id, l.actor_label, s.full_name name FROM audit_logs l LEFT JOIN staff s ON s.id = l.actor_staff_id
     ORDER BY l.id DESC LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`)).rows;
  return (
    <>
      <PageTitle title="Audit log" />
      <p className="mb-3 text-sm text-navy-700">Append-only record of sign-ins, patient record views and changes. It contains no patient contact details.</p>
      <div className="glass overflow-x-auto rounded-3xl"><table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-navy-900/10 text-navy-700"><tr><th className="p-3">When</th><th className="p-3">Who</th><th className="p-3">Action</th><th className="p-3">Record</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id} className="border-b border-navy-900/5 last:border-0"><td className="p-3 whitespace-nowrap">{formatDateTime(r.created_at)}</td><td className="p-3">{r.name ?? r.actor_label}</td><td className="p-3">{r.action.replaceAll("_", " ")}</td><td className="p-3 font-mono text-xs">{r.entity}{r.entity_id ? ` ${r.entity_id.slice(0, 8)}` : ""}</td></tr>)}</tbody>
      </table></div>
      <Pager page={page} pages={Math.max(1, Math.ceil(total / PAGE))} params={{}} base="/admin/audit" />
      <Card className="mt-4"><p className="text-sm">Total entries: {total}</p></Card>
    </>
  );
}
