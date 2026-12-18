import { after, NextResponse } from "next/server";
import { dispatchSafely } from "@/server/notifications/dispatch";
import { bookingSchema, createBooking, SlotUnavailableError } from "@/server/booking/create";
import { clientIp, rateLimit, sameOrigin } from "@/server/security";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const parsed = bookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please check your details.", fields: parsed.error.issues.map((i) => i.path.join(".")) }, { status: 400 });
  }
  if (parsed.data.website) return NextResponse.json({ error: "Rejected" }, { status: 400 }); // honeypot

  try {
    if (!(await rateLimit(`book:${clientIp(req.headers)}`, 5, 600))) return NextResponse.json({ error: "Too many booking attempts. Please try again later or call the clinic." }, { status: 429 });
    const { website: _w, ...input } = parsed.data;
    void _w;
    const b = await createBooking(input);
    after(dispatchSafely); // send emails after the response; failures are recorded, never thrown
    return NextResponse.json({ reference: b.reference, token: b.token, startsAt: b.startsAt.toISOString() }, { status: 201 });
  } catch (e) {
    if (e instanceof SlotUnavailableError) return NextResponse.json({ error: "That time was just taken. Please choose another." }, { status: 409 });
    console.error("booking failed", (e as Error).message); // no PII in logs
    return NextResponse.json({ error: "We could not save your booking. Please try again or call the clinic." }, { status: 500 });
  }
}
