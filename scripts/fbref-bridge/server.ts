/**
 * Own-solution FBRef fetch bridge.
 *
 * Uses YOUR real Chrome (home IP). Two modes:
 *   1) Attach to Chrome you already opened with remote debugging (best for Cloudflare)
 *   2) Launch Chrome via Playwright if nothing is attached
 *
 * Start Chrome (recommended, once):
 *   npm run fbref-chrome
 *
 * Start bridge:
 *   npm run fbref-bridge
 *
 * Expose to Convex (optional tunnel):
 *   npm run fbref-bridge:tunnel
 *
 * Convex env:
 *   FBREF_FETCH_PROVIDER=bridge
 *   FBREF_BRIDGE_URL=https://….trycloudflare.com
 *   FBREF_BRIDGE_SECRET=<same as BRIDGE_SECRET>
 */

import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { chromium, type Browser } from "playwright";

const PORT = Number(process.env.BRIDGE_PORT ?? 8787);
const SECRET = process.env.BRIDGE_SECRET ?? "vibefit-dev-bridge";
const CDP_URL = process.env.CHROME_CDP_URL ?? "http://127.0.0.1:9222";
const HEADLESS = process.env.BRIDGE_HEADLESS !== "0";

const app = new Hono();
let browser: Browser | null = null;
let attached = false;
let lastUsed = 0;

async function getBrowser(): Promise<Browser> {
  if (browser?.isConnected()) return browser;

  // Prefer attaching to a real Chrome window (passes Cloudflare far more reliably)
  try {
    browser = await chromium.connectOverCDP(CDP_URL);
    attached = true;
    console.log(`Attached to Chrome via CDP ${CDP_URL}`);
    return browser;
  } catch {
    attached = false;
  }

  try {
    browser = await chromium.launch({
      channel: "chrome",
      headless: HEADLESS,
      args: ["--disable-blink-features=AutomationControlled"],
    });
  } catch {
    browser = await chromium.launch({
      headless: HEADLESS,
      args: ["--disable-blink-features=AutomationControlled"],
    });
  }
  console.log(`Launched Chrome (headless=${HEADLESS}, attached=false)`);
  return browser;
}

async function fetchPage(url: string): Promise<{ html: string; title: string; status: number }> {
  const b = await getBrowser();

  // When attached to an existing Chrome, reuse the default context
  const context = attached
    ? b.contexts()[0] ?? (await b.newContext())
    : await b.newContext({
        userAgent:
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36",
        locale: "en-US",
        viewport: { width: 1440, height: 900 },
      });

  if (!attached) {
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "webdriver", { get: () => undefined });
    });
  }

  const page = await context.newPage();
  try {
    const resp = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 90_000,
    });

    await page
      .waitForFunction(
        () =>
          !/just a moment/i.test(document.title) &&
          !(document.body?.innerText ?? "").includes(
            "Performing security verification"
          ),
        { timeout: 90_000 }
      )
      .catch(() => undefined);

    await page
      .waitForSelector(
        '#meta, table, [data-stat="player"], [data-stat="formation"]',
        { timeout: 45_000 }
      )
      .catch(() => undefined);

    const title = await page.title();
    const html = await page.content();
    lastUsed = Date.now();
    return { html, title, status: resp?.status() ?? 200 };
  } finally {
    await page.close().catch(() => undefined);
    // Never close the shared attached context — that would kill the user's Chrome tabs
    if (!attached) await context.close().catch(() => undefined);
  }
}

app.get("/health", async (c) => {
  let cdp = false;
  try {
    const r = await fetch(`${CDP_URL}/json/version`);
    cdp = r.ok;
  } catch {
    cdp = false;
  }
  return c.json({
    ok: true,
    headless: HEADLESS,
    attached,
    cdpAvailable: cdp,
    browserOpen: !!browser?.isConnected(),
    lastUsed,
  });
});

app.post("/fetch", async (c) => {
  const auth = c.req.header("x-bridge-secret") ?? "";
  if (auth !== SECRET) return c.json({ error: "unauthorized" }, 401);

  const body = (await c.req.json().catch(() => ({}))) as { url?: string };
  const url = body.url?.trim();
  if (!url || !/^https:\/\/(www\.)?fbref\.com\//i.test(url)) {
    return c.json({ error: "url must be an https://fbref.com/… page" }, 400);
  }

  try {
    const result = await fetchPage(url);
    const blocked =
      /just a moment/i.test(result.title) ||
      /Performing security verification/i.test(result.html);
    if (blocked) {
      return c.json(
        {
          error: "cloudflare_challenge",
          title: result.title,
          hint: "Run npm run fbref-chrome (real Chrome window), then retry.",
          status: result.status,
        },
        503
      );
    }
    return c.json({
      status: result.status,
      title: result.title,
      html: result.html,
      bytes: result.html.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return c.json(
      {
        error: message,
        hint: "Is Chrome running with remote debugging? npm run fbref-chrome",
      },
      500
    );
  }
});

console.log(
  `FBRef bridge on http://127.0.0.1:${PORT}\n` +
    `  1) npm run fbref-chrome\n` +
    `  2) (this process already running)\n` +
    `  3) npm run fbref-bridge:tunnel   # give Convex a public URL\n` +
    `  secret header x-bridge-secret: ${SECRET}`
);

serve({ fetch: app.fetch, port: PORT, hostname: "127.0.0.1" });

setInterval(() => {
  // Only auto-close browsers we launched ourselves
  if (!attached && browser && Date.now() - lastUsed > 10 * 60_000) {
    void browser.close().then(() => {
      browser = null;
    });
  }
}, 60_000);
