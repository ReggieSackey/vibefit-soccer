/**
 * FBRef HTML fetch for Convex actions.
 *
 * FBRef uses Cloudflare Turnstile — Convex datacenter fetch gets 403.
 * Primary solution: our own browser bridge on a home machine
 * (scripts/fbref-bridge) exposed via Cloudflare Tunnel.
 *
 *   FBREF_FETCH_PROVIDER=bridge
 *   FBREF_BRIDGE_URL=https://….trycloudflare.com
 *   FBREF_BRIDGE_SECRET=…   (must match bridge BRIDGE_SECRET)
 *
 * Optional paid fallbacks still supported: scrapingbee | zenrows | scrapfly
 */

export type FbrefFetchMeta = {
  provider: string;
  status: number;
  bytes: number;
};

function providerName() {
  return (process.env.FBREF_FETCH_PROVIDER ?? "bridge").toLowerCase().trim();
}

function looksLikeChallenge(html: string, status: number) {
  if (status === 403 || status === 503) return true;
  return (
    /just a moment/i.test(html) ||
    /cf-mitigated/i.test(html) ||
    /challenge-platform/i.test(html) ||
    /Enable JavaScript and cookies to continue/i.test(html) ||
    /Performing security verification/i.test(html)
  );
}

async function fetchBridge(url: string): Promise<{ html: string; status: number }> {
  const base = process.env.FBREF_BRIDGE_URL?.replace(/\/$/, "");
  const secret = process.env.FBREF_BRIDGE_SECRET;
  if (!base) {
    throw new Error(
      "FBREF_BRIDGE_URL not set. Run npm run fbref-bridge (+ tunnel) and set the URL in Convex env."
    );
  }
  if (!secret) {
    throw new Error("FBREF_BRIDGE_SECRET not set (must match the bridge BRIDGE_SECRET).");
  }

  const res = await fetch(`${base}/fetch`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-bridge-secret": secret,
    },
    body: JSON.stringify({ url }),
  });

  const raw = await res.text();
  let parsed: {
    html?: string;
    status?: number;
    error?: string;
    title?: string;
  } = {};
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`Bridge returned non-JSON (HTTP ${res.status}): ${raw.slice(0, 200)}`);
  }

  if (!res.ok || parsed.error) {
    throw new Error(
      `Bridge fetch failed (HTTP ${res.status}): ${parsed.error ?? parsed.title ?? raw.slice(0, 200)}`
    );
  }
  if (!parsed.html) throw new Error("Bridge returned no html");
  return { html: parsed.html, status: parsed.status ?? 200 };
}

async function fetchScrapingBee(url: string): Promise<{ html: string; status: number }> {
  const key = process.env.SCRAPINGBEE_API_KEY;
  if (!key) throw new Error("SCRAPINGBEE_API_KEY not set");
  const endpoint = new URL("https://app.scrapingbee.com/api/v1/");
  endpoint.searchParams.set("api_key", key);
  endpoint.searchParams.set("url", url);
  endpoint.searchParams.set("render_js", "true");
  endpoint.searchParams.set("stealth_proxy", "true");
  endpoint.searchParams.set("country_code", "us");
  endpoint.searchParams.set("wait", "3000");
  const res = await fetch(endpoint.toString(), { redirect: "follow" });
  return { html: await res.text(), status: res.status };
}

async function fetchZenRows(url: string): Promise<{ html: string; status: number }> {
  const key = process.env.ZENROWS_API_KEY;
  if (!key) throw new Error("ZENROWS_API_KEY not set");
  const endpoint = new URL("https://api.zenrows.com/v1/");
  endpoint.searchParams.set("apikey", key);
  endpoint.searchParams.set("url", url);
  endpoint.searchParams.set("js_render", "true");
  endpoint.searchParams.set("premium_proxy", "true");
  endpoint.searchParams.set("antibot", "true");
  const res = await fetch(endpoint.toString(), { redirect: "follow" });
  return { html: await res.text(), status: res.status };
}

async function fetchScrapfly(url: string): Promise<{ html: string; status: number }> {
  const key = process.env.SCRAPFLY_API_KEY;
  if (!key) throw new Error("SCRAPFLY_API_KEY not set");
  const endpoint = new URL("https://api.scrapfly.io/scrape");
  endpoint.searchParams.set("key", key);
  endpoint.searchParams.set("url", url);
  endpoint.searchParams.set("asp", "true");
  endpoint.searchParams.set("render_js", "true");
  endpoint.searchParams.set("country", "us");
  const res = await fetch(endpoint.toString(), { redirect: "follow" });
  const raw = await res.text();
  try {
    const parsed = JSON.parse(raw) as {
      result?: { content?: string; status_code?: number };
    };
    return {
      html: parsed.result?.content ?? raw,
      status: parsed.result?.status_code ?? res.status,
    };
  } catch {
    return { html: raw, status: res.status };
  }
}

/**
 * Fetch FBRef HTML via the configured provider (default: own browser bridge).
 */
export async function fetchFbrefHtml(
  url: string
): Promise<{ html: string; meta: FbrefFetchMeta }> {
  const provider = providerName();
  let html: string;
  let status: number;

  switch (provider) {
    case "bridge":
      ({ html, status } = await fetchBridge(url));
      break;
    case "scrapingbee":
      ({ html, status } = await fetchScrapingBee(url));
      break;
    case "zenrows":
      ({ html, status } = await fetchZenRows(url));
      break;
    case "scrapfly":
      ({ html, status } = await fetchScrapfly(url));
      break;
    default:
      throw new Error(
        `Unknown FBREF_FETCH_PROVIDER="${provider}". Use bridge (recommended) | scrapingbee | zenrows | scrapfly`
      );
  }

  if (status === 429) {
    throw new Error(`429 rate limit from ${provider} for ${url}`);
  }

  const hasRealContent =
    /data-stat="(player|formation)"/i.test(html) ||
    /Manager:/i.test(html) ||
    /sports.?reference/i.test(html);

  // Intermediate CF responses can report 403 even after the page resolves in-browser.
  if (!hasRealContent && (looksLikeChallenge(html, status) || status >= 400)) {
    throw new Error(
      `FBRef blocked via ${provider} (HTTP ${status}) for ${url}. ` +
        (provider === "bridge"
          ? "Is Chrome running? npm run fbref-chrome — then retry."
          : "Check provider credits / settings.")
    );
  }

  if (html.length < 2000 || !hasRealContent) {
    throw new Error(
      `FBRef response via ${provider} looks empty/wrong for ${url} (${html.length} bytes)`
    );
  }

  return {
    html,
    meta: { provider, status, bytes: html.length },
  };
}
