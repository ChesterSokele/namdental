import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { processQueue } from "@/server/notifications/dispatch";

export const dynamic = "force-dynamic";

/** Retry sweep. Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret ?? ""}`;
  const ok = Boolean(secret) && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await processQueue({ limit: 50 }));
  } catch (e) {
    console.error("cron dispatch failed", (e as Error).message);
    return NextResponse.json({ error: "Dispatch failed" }, { status: 500 });
  }
}
