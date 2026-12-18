/**
 * Browser checks: accessibility (axe, WCAG 2.2 AA), responsive overflow, reduced motion, keyboard use, console errors.
 * Run against a production build with the dev database seeded:
 *   npm run build && npx next start -p 3100 &  BASE_URL=http://localhost:3100 node tests/e2e/browser.cjs
 * Needs Playwright (global or `npm i -D playwright`) and axe-core (devDependency).
 */
const { chromium } = require("playwright");
const fs = require("node:fs");
const axeSource = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const B = process.env.BASE_URL || "http://localhost:3100";
const IGNORE_REQ = /google\.com|gstatic|googleapis/;
let failures = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failures++; };

async function axe(page, label) {
  await page.waitForTimeout(600); // let enter/exit animations finish: axe would otherwise sample mid-fade colours
  await page.evaluate(axeSource);
  const r = await page.evaluate(() => axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] }, rules: { "region": { enabled: false } } }));
  const v = r.violations.filter((x) => !/google/.test(JSON.stringify(x.nodes.map((n) => n.html))));
  ok(v.length === 0, `a11y ${label}` + (v.length ? "\n   " + v.map((x) => `${x.id} (${x.impact}) x${x.nodes.length}: ${x.nodes[0].target.join(" ")} — ${x.help}`).join("\n   ") : ""));
}

async function login(page, email) {
  await page.goto(B + "/admin/login");
  await page.fill("#email", email); await page.fill("#password", "DevPassword123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(B + "/admin");
}

(async () => {
  const browser = await chromium.launch();
  const consoleErrors = [];
  const newPage = async (opts = {}) => {
    const ctx = await browser.newContext(opts); const p = await ctx.newPage();
    p.on("pageerror", (e) => consoleErrors.push("pageerror: " + e.message));
    p.on("console", (m) => m.type() === "error" && !IGNORE_REQ.test(m.text()) && !/Failed to load resource/.test(m.text()) && consoleErrors.push("console: " + m.text()));
    return p;
  };

  const publicPaths = ["/", "/about", "/services", "/services/dentures", "/team", "/contact", "/faq", "/book", "/privacy", "/booking/manage", "/admin/login", "/does-not-exist"];
  const p = await newPage();
  for (const path of publicPaths) { await p.goto(B + path, { waitUntil: "networkidle" }); await axe(p, path); }

  // booking wizard steps
  await p.goto(B + "/book", { waitUntil: "networkidle" });
  await p.getByRole("radio").first().check({ force: true });
  await axe(p, "wizard step 1 (selected)");
  await p.getByRole("button", { name: "Continue" }).click(); await axe(p, "wizard step 2");
  await p.getByRole("button", { name: "Continue" }).click();
  const d = new Date(Date.now() + 86400000 * 3); while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);
  await p.fill("#date", d.toISOString().slice(0, 10)); await p.getByRole("radio").first().waitFor();
  await axe(p, "wizard step 3 (times)");
  await p.getByRole("radio").nth(1).click(); await p.getByRole("button", { name: "Continue" }).click();
  await p.getByRole("button", { name: "Review" }).click(); await axe(p, "wizard step 4 (validation errors shown)");
  await p.fill("#fullName", "A11y FICTIONAL"); await p.fill("#phone", "0815550000"); await p.fill("#email", "a11y@example.test"); await p.check("input[type=checkbox]");
  await p.getByRole("button", { name: "Review" }).click(); await axe(p, "wizard step 5 (review)");
  await p.getByRole("button", { name: "Submit request" }).click(); await p.getByText("Appointment request received").waitFor(); await axe(p, "wizard confirmation");

  // admin pages
  const adm = await newPage();
  await login(adm, "admin@example.test");
  for (const path of ["/admin", "/admin/appointments", "/admin/calendar?view=month", "/admin/calendar?view=week", "/admin/calendar?view=day", "/admin/patients", "/admin/patients/new", "/admin/staff", "/admin/audit", "/admin/notifications",
    "/admin/settings?tab=hours", "/admin/settings?tab=services", "/admin/settings?tab=dentists", "/admin/settings?tab=rules", "/admin/settings?tab=holidays", "/admin/settings?tab=notifications"]) {
    await adm.goto(B + path, { waitUntil: "networkidle" }); await axe(adm, path);
  }
  await adm.goto(B + "/admin/appointments"); await adm.getByRole("link", { name: /^Open/ }).first().click(); await adm.waitForLoadState("networkidle"); await axe(adm, "appointment detail");
  await adm.goto(B + "/admin/patients"); await adm.getByRole("link", { name: /FICTIONAL/ }).first().click(); await adm.waitForLoadState("networkidle"); await axe(adm, "patient profile");

  // responsive overflow
  for (const w of [320, 375, 768, 1024, 1440]) {
    const rp = await newPage({ viewport: { width: w, height: 800 } });
    for (const path of ["/", "/services", "/team", "/contact", "/faq", "/book", "/about"]) {
      await rp.goto(B + path, { waitUntil: "networkidle" });
      const over = await rp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      ok(over <= 1, `no horizontal overflow ${path} @${w}px` + (over > 1 ? ` (+${over}px)` : ""));
    }
    await login(rp, "admin@example.test");
    for (const path of ["/admin", "/admin/appointments", "/admin/calendar?view=month", "/admin/patients", "/admin/settings?tab=hours", "/admin/settings?tab=dentists"]) {
      await rp.goto(B + path, { waitUntil: "networkidle" });
      const over = await rp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      ok(over <= 1, `no horizontal overflow ${path} @${w}px` + (over > 1 ? ` (+${over}px)` : ""));
    }
  }

  // reduced motion
  const rm = await newPage({ reducedMotion: "reduce" });
  await rm.goto(B + "/", { waitUntil: "networkidle" });
  const running = await rm.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getComputedTiming().iterations === Infinity).length);
  ok(running === 0, `reduced motion: no infinite animations running (${running})`);
  ok(await rm.getByText(/^1[0-9]$/).first().isVisible(), "reduced motion: statistics show final values immediately");

  // keyboard
  const kb = await newPage({ viewport: { width: 390, height: 800 } });
  await kb.goto(B + "/", { waitUntil: "networkidle" });
  await kb.keyboard.press("Tab");
  ok(await kb.evaluate(() => document.activeElement?.textContent?.trim() === "Skip to content"), "keyboard: first Tab stop is the skip link");
  const menu = kb.getByRole("button", { name: "Open menu" });
  await menu.focus(); await kb.keyboard.press("Enter");
  ok(await kb.locator("#mobile-menu").isVisible(), "keyboard: Enter opens the mobile menu");
  await kb.keyboard.press("Escape"); await kb.waitForTimeout(400);
  ok(!(await kb.locator("#mobile-menu").isVisible()), "keyboard: Escape closes the mobile menu");
  await kb.goto(B + "/faq"); const q = kb.getByRole("button", { name: /How do I book/ }); await q.focus(); await kb.keyboard.press("Enter");
  ok((await q.getAttribute("aria-expanded")) === "true", "keyboard: FAQ item expands with Enter");

  // noindex on private pages
  for (const path of ["/admin/login", "/booking/manage"]) {
    const html = await (await p.request.get(B + path)).text();
    ok(/<meta name="robots" content="noindex/.test(html), `noindex on ${path}`);
  }
  const robots = await (await p.request.get(B + "/robots.txt")).text();
  ok(/Disallow: \/admin/.test(robots) && /Sitemap:/.test(robots), "robots.txt blocks /admin and lists the sitemap");
  const sm = await (await p.request.get(B + "/sitemap.xml")).text();
  ok(!/admin|booking\/manage/.test(sm), "sitemap contains no private URLs");

  ok(consoleErrors.length === 0, `no console/page errors${consoleErrors.length ? ": " + [...new Set(consoleErrors)].slice(0, 5).join(" | ") : ""}`);
  await browser.close();
  console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error("ERROR", e.message.split("\n")[0]); process.exit(1); });
