// Reference data every environment needs: services, opening hours, booking rules.
// Durations are PLACEHOLDERS (30 min) for the clinic to configure.
import { Client } from "pg";
import { clinic } from "../src/content/clinic";
import { services } from "../src/content/services";

async function main() {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  for (const [i, s] of services.entries()) {
    await c.query(
      `INSERT INTO services (slug, title, summary, duration_minutes, sort_order) VALUES ($1,$2,$3,30,$4)
       ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, summary = EXCLUDED.summary, sort_order = EXCLUDED.sort_order`,
      [s.slug, s.title, s.summary, i]);
  }
  const hasHours = await c.query("SELECT 1 FROM business_hours LIMIT 1");
  if (!hasHours.rowCount) {
    // Mon-Fri 08:00-17:00, Sat 09:30-14:00 (unverified; editable in admin settings).
    for (const wd of [1, 2, 3, 4, 5]) await c.query("INSERT INTO business_hours (weekday, opens, closes) VALUES ($1,'08:00','17:00')", [wd]);
    await c.query("INSERT INTO business_hours (weekday, opens, closes) VALUES (6,'09:30','14:00')");
  }
  await c.query(`INSERT INTO settings (key, value) VALUES ('booking_rules', '{"slotIntervalMinutes":30,"minLeadMinutes":120,"maxAdvanceDays":60}') ON CONFLICT DO NOTHING`);
  await c.query(`INSERT INTO settings (key, value) VALUES ('clinic', $1) ON CONFLICT DO NOTHING`, [JSON.stringify({ name: clinic.name, email: clinic.email })]);
  console.log("reference data seeded");
  await c.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
