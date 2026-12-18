// Production bootstrap: npx tsx scripts/create-admin.ts email "Full Name"   (password read from ADMIN_PASSWORD env)
import { Client } from "pg";
import { hashPassword, passwordPolicyError } from "../src/server/auth/password";

async function main() {
  const [email, name] = process.argv.slice(2);
  const pw = process.env.ADMIN_PASSWORD ?? "";
  if (!email || !name) throw new Error('usage: ADMIN_PASSWORD=... tsx scripts/create-admin.ts email "Full Name"');
  const err = passwordPolicyError(pw);
  if (err) throw new Error(err);
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  await c.query("INSERT INTO staff (email, full_name, role, password_hash) VALUES ($1,$2,'super_admin',$3)", [email, name, await hashPassword(pw)]);
  console.log("super admin created");
  await c.end();
}
main().catch((e) => { console.error(e.message); process.exit(1); });
