// End-to-end journey against a running METS server (`npm run build && npm start`, or `npm run dev`).
//
//   npm run e2e                     # 1280 + 375 px, dark + light
//   E2E_BASE=http://host:3000 npm run e2e
//   E2E_MEDIA=docs/media npm run e2e  # also saves README screenshots and a demo video
//
// Each run signs up a fresh user and walks the whole app: profile and targets, a ranked split with the
// warp transition, a meal from the ingredient calculator, a workout from the plan with the overload
// autopilot, then the Today coach brief and Progress alignment. Any console error, page error, failed
// request or horizontal overflow fails the run. The browser clock is set to this week's Monday so the
// plan's first day is always a training day.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.env.E2E_BASE ?? "http://localhost:3000";
const MEDIA = process.env.E2E_MEDIA;
const CHROME = process.env.CHROME_PATH;
const ONLY = process.env.E2E_ONLY; // e.g. "mobile/dark"
const SIZES = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 375, height: 812 },
];
const SCHEMES = ["dark", "light"];

/** Monday of the current week, 09:00 local time. */
function thisMonday() {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  d.setHours(9, 0, 0, 0);
  return d;
}

const browser = await chromium.launch(CHROME ? { executablePath: CHROME, args: ["--no-sandbox"] } : {});
if (MEDIA) mkdirSync(MEDIA, { recursive: true });
const failures = [];
let shots = 0;
let runs = 0;

/** Browser helpers for one run, recording every problem instead of stopping at the first. */
function helpers(page, size, scheme, problems) {
  return {
    page,
    size,
    scheme,
    settle: (ms = 900) => page.waitForTimeout(ms),
    shot: async (name, opts = {}) => {
      if (!MEDIA || scheme !== "dark") return;
      await page.screenshot({ path: `${MEDIA}/${name}-${size.width}.png`, ...opts });
      shots++;
    },
    noOverflow: async (where) => {
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 1) problems.push(`${where}: page is ${over}px wider than the viewport`);
    },
    expectText: (text, where) => page.getByText(text).first().waitFor({ timeout: 8000 }).catch(() => problems.push(`${where}: missing "${text}"`)),
    // Sticky footers move while the page scrolls; let the scroll finish before tapping.
    tap: async (locator) => {
      await locator.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      await locator.click();
    },
  };
}

/** The journey, in order. Each step gets the helpers above. */
const STEPS = [
  ["sign up", async ({ page, size, scheme, settle, shot }) => {
    await page.goto(`${BASE}/signin`);
    await settle(1200);
    await shot("signin");
    await page.getByText("Create an account").click();
    await page.getByLabel("Name").fill("Adhi");
    await page.getByLabel("Email").fill(`e2e-${Date.now()}-${size.width}-${scheme}@mets.test`);
    await page.getByLabel("Password").fill("e2e-password-123");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(`${BASE}/`);
  }],
  ["profile and targets", async ({ page, settle, tap, noOverflow, expectText }) => {
    await page.goto(`${BASE}/more`);
    await page.getByLabel("Birth date").fill("2002-06-01");
    await page.getByLabel("Sex for the energy formula").selectOption("male");
    await page.getByLabel("Height (cm)").fill("175");
    await page.getByLabel("Activity level").selectOption("sedentary");
    await page.getByLabel("Goal").selectOption("lose");
    await page.getByLabel(/Rate \(kg per week\)/).fill("-0.5");
    await tap(page.getByRole("button", { name: "Save profile" }));
    await page.getByLabel("Current weight (kg)").fill("85");
    await expectText("Suggested calories", "targets");
    await tap(page.getByRole("button", { name: "Use suggested targets" }));
    await settle();
    await noOverflow("More");
  }],
  ["ranked split with warp", async ({ page, settle, shot, noOverflow, expectText }) => {
    await page.goto(`${BASE}/training`);
    await page.getByRole("button", { name: "Find my split" }).click();
    await page.getByRole("button", { name: "Intermediate" }).click();
    await page.getByRole("button", { name: "Build muscle" }).click();
    await settle(600);
    await shot("split-ranking");
    await noOverflow("Split ranking");
    await page.getByRole("button", { name: "Choose" }).first().click();
    await settle(1300);
    await shot("split-warp");
    await page.getByRole("button", { name: "Use the coach plan" }).click({ timeout: 8000 });
    await expectText("Start this session", "plan");
    await shot("training-plan");
  }],
  ["meal from the ingredient calculator", async ({ page, settle, shot, tap, noOverflow, expectText }) => {
    await page.goto(`${BASE}/nutrition`);
    await page.getByRole("button", { name: "Add meal" }).first().click();
    await page.getByLabel("Calculate from ingredients").fill("Soya bhurji: 80g soya chunks, 1 onion, 1 tomato, 1 tsp oil, 2 rotis");
    await settle(500);
    await page.getByLabel("Calculate from ingredients").scrollIntoViewIfNeeded();
    await shot("meal-calculator");
    await tap(page.getByRole("button", { name: /to meal/ }));
    await tap(page.getByRole("button", { name: "Save meal" }));
    await expectText("2 pieces", "meal list");
    await expectText("Close the gap", "gap closer");
    await settle();
    await noOverflow("Nutrition");
  }],
  ["workout with overload autopilot", async ({ page, settle, shot, tap, noOverflow, expectText }) => {
    await page.goto(`${BASE}/training`);
    await page.getByRole("button", { name: "Start this session" }).click();
    const kg = page.getByLabel(/^Set \d kg$/);
    await kg.first().waitFor(); // the form opens once the plan's exercises exist
    const n = await kg.count();
    // Three sets per exercise: compound lifts first, then isolation work.
    for (let i = 0; i < n; i++) await kg.nth(i).fill(i < 12 ? "60" : "12.5");
    const reps = page.getByLabel(/^Set \d Reps$/);
    for (let i = 0; i < (await reps.count()); i++) await reps.nth(i).fill("15");
    await tap(page.getByRole("button", { name: "Save workout" }));
    await expectText("Next:", "overload autopilot");
    await expectText("add the smallest jump", "overload autopilot adds load");
    await settle();
    await shot("overload");
    await noOverflow("Training");
  }],
  ["today and progress", async ({ page, settle, shot, noOverflow, expectText }) => {
    await page.goto(`${BASE}/`);
    await expectText("Coach brief", "today");
    await expectText(/Training day|done/, "today brief");
    await settle(2200);
    await shot("today");
    await noOverflow("Today");
    await page.goto(`${BASE}/progress`);
    await expectText("Coaching alignment", "progress");
    await settle(1200);
    await shot("progress");
    await noOverflow("Progress");
  }],
];

const firstLines = (e) => e.message.split("\n").filter((l) => l.trim() && !l.includes("Call log")).slice(0, 2).join(" ").replace(/\s+/g, " ");

async function journey(size, scheme) {
  const tag = `${size.name}/${scheme}`;
  const video = MEDIA && size.name === "desktop" && scheme === "dark" ? { dir: `${MEDIA}/.video`, size: { width: size.width, height: size.height } } : undefined;
  // A distinct client address per run keeps sign-up under the per-IP rate limit when the server trusts
  // x-forwarded-for (the local default). Behind a real proxy the header is overwritten anyway.
  const ip = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${++runs}`;
  const context = await browser.newContext({ viewport: size, colorScheme: scheme, timezoneId: "Asia/Kolkata", recordVideo: video, extraHTTPHeaders: { "x-forwarded-for": ip } });
  const page = await context.newPage();
  await page.clock.setFixedTime(thisMonday());
  const problems = [];
  page.on("console", (m) => m.type() === "error" && problems.push(`console: ${m.text()} (${m.location().url})`));
  page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
  page.on("response", (r) => r.status() >= 400 && r.status() !== 401 && problems.push(`HTTP ${r.status()} ${r.url()}`));

  const h = helpers(page, size, scheme, problems);
  for (const [name, run] of STEPS) {
    const failed = await run(h).then(() => false, (e) => (problems.push(`${name}: ${firstLines(e)}`), true));
    if (!failed) continue;
    // Later steps depend on this one; keep a picture of the page for debugging.
    await page.screenshot({ path: `e2e-failure-${size.name}-${scheme}.png`, fullPage: true }).catch(() => {});
    break;
  }
  await context.close();
  if (video) console.log(`video: ${await page.video()?.path()}`);
  const unique = [...new Set(problems)];
  console.log(`${unique.length ? "✗" : "✓"} ${tag}${unique.length ? `\n  - ${unique.join("\n  - ")}` : ""}`);
  failures.push(...unique.map((p) => `${tag}: ${p}`));
}

for (const size of SIZES) for (const scheme of SCHEMES) if (!ONLY || ONLY === `${size.name}/${scheme}`) await journey(size, scheme);
await browser.close();
if (MEDIA) console.log(`${shots} screenshots in ${MEDIA}`);
if (failures.length) {
  console.error(`\n${failures.length} problem(s)`);
  process.exit(1);
}
console.log(`\nE2E journey passed (${runs} run${runs === 1 ? "" : "s"})`);
