// DEVELOPMENT ONLY. All people below are FICTIONAL. Never run against production.
import { Client } from "pg";
import { hashPassword } from "../src/server/auth/password";

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed dev data in production");
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  const pw = await hashPassword("DevPassword123!");
  const staff = [
    ["admin@example.test", "FICTIONAL Super Admin", "super_admin"],
    ["reception@example.test", "FICTIONAL Receptionist", "receptionist"],
    ["dentist@example.test", "FICTIONAL Dentist Login", "dentist"],
  ];
  for (const [email, name, role] of staff) {
    await c.query("INSERT INTO staff (email, full_name, role, password_hash) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING", [email, name, role, pw]);
  }
  const has = await c.query("SELECT 1 FROM dentists WHERE full_name = 'Dr FICTIONAL Dentist'");
  if (!has.rowCount) {
    const st = await c.query("SELECT id FROM staff WHERE email = 'dentist@example.test'");
    const d = await c.query("INSERT INTO dentists (staff_id, full_name, title) VALUES ($1,'Dr FICTIONAL Dentist','Dentist (fictional dev data)') RETURNING id", [st.rows[0].id]);
    for (const wd of [1, 2, 3, 4, 5]) await c.query("INSERT INTO dentist_availability (dentist_id, weekday, starts, ends) VALUES ($1,$2,'08:00','17:00')", [d.rows[0].id, wd]);
    await c.query("INSERT INTO dentist_services (dentist_id, service_id) SELECT $1, id FROM services", [d.rows[0].id]);
  }
  console.log("dev data seeded (login: admin@example.test / DevPassword123!)");
  await c.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
