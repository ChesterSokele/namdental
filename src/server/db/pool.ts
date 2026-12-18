import { Pool, type PoolClient } from "pg";

declare global { var __pgPool: Pool | undefined }

export function getPool(): Pool {
  if (!globalThis.__pgPool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    globalThis.__pgPool = new Pool({ connectionString: url, max: 10 });
  }
  return globalThis.__pgPool;
}

export const query = <T extends object = Record<string, unknown>>(text: string, params: unknown[] = []) =>
  getPool().query<T>(text, params);

export async function withTransaction<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await getPool().connect();
  try {
    await c.query("BEGIN");
    const r = await fn(c);
    await c.query("COMMIT");
    return r;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
