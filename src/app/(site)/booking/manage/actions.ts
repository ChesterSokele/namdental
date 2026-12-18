"use server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { dispatchSafely } from "@/server/notifications/dispatch";
import { headers } from "next/headers";
import { z } from "zod";
import { requestCancel, requestReschedule } from "@/server/booking/manage";
import { clientIp, rateLimit } from "@/server/security";

const base = z.object({ ref: z.string().min(6).max(20), token: z.string().min(20).max(100), note: z.string().max(300).optional() });

export async function manageAction(formData: FormData) {
  const p = base.safeParse(Object.fromEntries(formData));
  const kind = formData.get("kind");
  if (!p.success) redirect("/booking/manage?error=1");
  const { ref, token, note } = p.data;
  const back = `/booking/manage?ref=${encodeURIComponent(ref)}&token=${encodeURIComponent(token)}`;
  if (!(await rateLimit(`manage:${clientIp(await headers())}`, 10, 600))) redirect(`${back}&result=limited`);
  const ok = kind === "cancel" ? await requestCancel(ref, token, note) : kind === "reschedule" ? await requestReschedule(ref, token, note ?? "") : false;
  if (ok) after(dispatchSafely);
  redirect(`${back}&result=${ok ? kind : "failed"}`);
}
