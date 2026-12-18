import type { PoolClient } from "pg";
import { query } from "./db/pool";

type Entry = { actorStaffId?: string | null; actor: "staff" | "patient-web" | "system"; action: string; entity: string; entityId?: string; metadata?: Record<string, unknown> };

/** Metadata must never contain PII, passwords or tokens. */
export async function audit(e: Entry, client?: PoolClient) {
  const run = client ? client.query.bind(client) : query;
  await run(
    "INSERT INTO audit_logs (actor_staff_id, actor_label, action, entity, entity_id, metadata) VALUES ($1,$2,$3,$4,$5,$6)",
    [e.actorStaffId ?? null, e.actor, e.action, e.entity, e.entityId ?? null, JSON.stringify(e.metadata ?? {})],
  );
}
