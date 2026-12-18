import { Card, Field, Flash, PageTitle, btnCls, btnOutlineCls, inputCls } from "@/components/admin/ui";
import { listStaff } from "@/server/admin/staff";
import { canAssignRole, ROLES, roleLabel } from "@/server/auth/permissions";
import { requirePermission } from "@/server/auth/session";
import { createStaffAction, resetPasswordAction, updateStaffAction } from "../actions";

export const metadata = { title: "Staff" };

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const me = await requirePermission("staff:manage");
  const sp = await searchParams;
  const staff = await listStaff();
  const assignable = ROLES.filter((r) => canAssignRole(me.role, r));
  return (
    <>
      <PageTitle title="Staff" />
      <Flash ok={sp.ok} err={sp.err} />
      <div className="space-y-4">
        {staff.map((s) => {
          const locked = !canAssignRole(me.role, s.role);
          return (
            <Card key={s.id}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold">{s.full_name}</p><p className="text-sm text-navy-700">{s.email}{s.locked && " · temporarily locked after failed sign-ins"}{!s.active && " · inactive"}</p></div></div>
              {locked ? <p className="text-sm text-navy-700">Only a super admin can change this account.</p> : (
                <div className="grid gap-4 lg:grid-cols-2">
                  <form action={updateStaffAction} className="flex flex-wrap items-end gap-3">
                    <input type="hidden" name="id" value={s.id} />
                    <Field label="Role"><select name="role" defaultValue={s.role} className={inputCls}>{assignable.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}</select></Field>
                    <label className="flex items-center gap-2 pb-3"><input type="checkbox" name="active" defaultChecked={s.active} className="size-5" /><span className="text-sm font-semibold">Active</span></label>
                    <button className={btnOutlineCls}>Save</button>
                  </form>
                  <form action={resetPasswordAction} className="flex flex-wrap items-end gap-3">
                    <input type="hidden" name="id" value={s.id} />
                    <Field label="New password" hint="12+ characters with upper, lower case and a number."><input name="password" type="password" autoComplete="new-password" minLength={12} className={inputCls} required /></Field>
                    <button className={btnOutlineCls}>Reset password</button>
                  </form>
                </div>
              )}
            </Card>
          );
        })}
      </div>
      <Card className="mt-8 max-w-xl">
        <h2 className="mb-3 font-semibold">Add staff member</h2>
        <form action={createStaffAction} className="grid gap-4">
          <Field label="Full name"><input name="fullName" required className={inputCls} autoComplete="off" /></Field>
          <Field label="Email"><input name="email" type="email" required className={inputCls} autoComplete="off" /></Field>
          <Field label="Role"><select name="role" className={inputCls}>{assignable.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}</select></Field>
          <Field label="Temporary password" hint="12+ characters with upper, lower case and a number. Share it securely."><input name="password" type="password" autoComplete="new-password" minLength={12} required className={inputCls} /></Field>
          <div><button className={btnCls}>Add staff member</button></div>
        </form>
        <p className="mt-3 text-xs text-navy-700">To make a staff member bookable as a dentist, link them under Settings → Dentists.</p>
      </Card>
    </>
  );
}
