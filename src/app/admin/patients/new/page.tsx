import { Card, Field, Flash, PageTitle, areaCls, btnCls, inputCls } from "@/components/admin/ui";
import { requirePermission } from "@/server/auth/session";
import { registerPatientAction } from "../../actions";

export const metadata = { title: "Register patient" };

export default async function NewPatient({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  await requirePermission("patients:write");
  const { err } = await searchParams;
  return (
    <>
      <PageTitle title="Register patient" />
      <Flash err={err} />
      <Card className="max-w-xl">
        <form action={registerPatientAction} className="grid gap-4">
          <Field label="Full name"><input name="fullName" required minLength={2} maxLength={100} className={inputCls} autoComplete="off" /></Field>
          <Field label="Telephone"><input name="phone" type="tel" required className={inputCls} autoComplete="off" /></Field>
          <Field label="Email (optional)"><input name="email" type="email" className={inputCls} autoComplete="off" /></Field>
          <Field label="Preferred contact"><select name="contactMethod" className={inputCls}><option value="phone">Phone call</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option></select></Field>
          <Field label="Administrative notes (optional)" hint="Appointment administration only. Do not record diagnoses or medical details here."><textarea name="notes" rows={3} maxLength={1000} className={areaCls} /></Field>
          <div><button className={btnCls}>Register</button></div>
        </form>
      </Card>
    </>
  );
}
