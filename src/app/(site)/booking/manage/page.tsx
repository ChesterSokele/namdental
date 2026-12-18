import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { PageHero, Section } from "@/components/site/section";
import { clinic } from "@/content/clinic";
import { lookupForPatient } from "@/server/booking/manage";
import { formatDateTime } from "@/lib/time";
import { manageAction } from "./actions";

export const metadata: Metadata = { title: "Manage your booking", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const labels: Record<string, string> = { pending: "Pending clinic confirmation", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled", no_show: "Marked as missed" };

export default async function ManagePage({ searchParams }: { searchParams: Promise<{ ref?: string; token?: string; result?: string }> }) {
  const { ref, token, result } = await searchParams;
  const appt = ref && token ? await lookupForPatient(ref, token).catch(() => null) : null;
  return (
    <>
      <PageHero title="Manage your booking" />
      <Section className="pt-6">
        {!appt ? (
          <div role="alert" className="glass max-w-xl rounded-3xl p-8">
            <p className="font-semibold">We could not find that booking.</p>
            <p className="mt-2 text-navy-700">Please use the private link from your booking confirmation, or call {clinic.phones.bookings[0].display}.</p>
          </div>
        ) : (
          <div className="glass max-w-xl space-y-5 rounded-3xl p-8">
            {result && <p role="status" className="rounded-xl bg-brand-50 p-3">{result === "cancel" ? "Your cancellation request was sent. The clinic will confirm." : result === "reschedule" ? "Your reschedule request was sent. The clinic will contact you." : result === "limited" ? "Too many requests. Please try again later." : "That request could not be completed."}</p>}
            <dl className="space-y-2">
              <div><dt className="text-sm text-navy-700">Reference</dt><dd className="font-mono text-xl font-bold">{appt.reference}</dd></div>
              <div><dt className="text-sm text-navy-700">Service</dt><dd>{appt.service}</dd></div>
              <div><dt className="text-sm text-navy-700">When</dt><dd>{formatDateTime(appt.starts_at)}</dd></div>
              <div><dt className="text-sm text-navy-700">Status</dt><dd>{labels[appt.status]}</dd></div>
              {appt.cancel_requested_at && <div><dd className="font-medium">Cancellation requested — awaiting clinic.</dd></div>}
              {appt.reschedule_requested_at && <div><dd className="font-medium">Reschedule requested — awaiting clinic.</dd></div>}
            </dl>
            {["pending", "confirmed"].includes(appt.status) && (
              <>
                <form action={manageAction} className="space-y-3 border-t border-navy-900/10 pt-5">
                  <input type="hidden" name="ref" value={ref} /><input type="hidden" name="token" value={token} /><input type="hidden" name="kind" value="reschedule" />
                  <label htmlFor="rn" className="font-semibold">Ask to reschedule</label>
                  <textarea id="rn" name="note" required maxLength={300} rows={3} placeholder="Preferred new days or times" className="block w-full rounded-xl border border-navy-900/20 bg-white p-3" />
                  <Button type="submit" variant="outline">Request reschedule</Button>
                </form>
                <form action={manageAction} className="space-y-3 border-t border-navy-900/10 pt-5">
                  <input type="hidden" name="ref" value={ref} /><input type="hidden" name="token" value={token} /><input type="hidden" name="kind" value="cancel" />
                  <label htmlFor="cn" className="font-semibold">Cancel this appointment (optional reason)</label>
                  <input id="cn" name="note" maxLength={300} className="block h-12 w-full rounded-xl border border-navy-900/20 bg-white px-4" />
                  <Button type="submit" variant="outline" className="border-danger text-danger hover:border-danger hover:text-danger">Request cancellation</Button>
                </form>
              </>
            )}
          </div>
        )}
      </Section>
    </>
  );
}
