import { NextResponse } from "next/server";
import { z } from "zod";
import { getAvailability } from "@/server/booking/availability";
import { clientIp, rateLimit } from "@/server/security";
import { isIsoDate } from "@/lib/time";

export const dynamic = "force-dynamic";

const schema = z.object({ serviceId: z.uuid(), date: z.string().refine(isIsoDate), dentistId: z.union([z.uuid(), z.literal("any")]).optional() });

export async function GET(req: Request) {
  const parsed = schema.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  try {
    if (!(await rateLimit(`avail:${clientIp(req.headers)}`, 60, 60))) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    const { serviceId, date, dentistId } = parsed.data;
    const result = await getAvailability({ serviceId, date, dentistId: dentistId && dentistId !== "any" ? dentistId : null });
    // Only start times and dentist ids leave the server: no patient data.
    return NextResponse.json({ dentists: result.map((r) => ({ dentistId: r.dentistId, slots: r.slots.map((s) => s.toISOString()) })) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("availability failed", (e as Error).message);
    return NextResponse.json({ error: "Could not load availability" }, { status: 500 });
  }
}
