"use node";

/**
 * Convex-side FBRef scrape actions.
 * Rate-limited by ingest worker. Do NOT run these from the local agent session.
 */

import { internalAction } from "../_generated/server";
import { v } from "convex/values";
import { api } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import * as cheerio from "cheerio";
import { fetchFbrefHtml } from "./fbrefFetch";

async function fetchHtml(url: string): Promise<string> {
  const { html } = await fetchFbrefHtml(url);
  return html;
}

function num(text: string): number {
  const n = parseFloat(String(text).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/**
 * Scrape PL match logs for one player → playerMatchLogs (+ form patch).
 */
export const scrapePlayerMatchLogs = internalAction({
  args: {
    playerId: v.id("players"),
    fbrefId: v.string(),
    seasonYear: v.string(),
    competition: v.string(),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args): Promise<{ id: Id<"playerMatchLogs">; form: unknown }> => {
    const url = `https://fbref.com/en/players/${args.fbrefId}/matchlogs/${args.seasonYear}/`;
    const html = await fetchHtml(url);
    const $ = cheerio.load(html);

    const matches: {
      date: string;
      minutes: number;
      goals: number;
      assists: number;
      shots: number;
      shots_on_target: number;
      crosses: number;
      tackles_won: number;
      interceptions: number;
    }[] = [];

    const table =
      $('table[id*="matchlogs"]').first().length > 0
        ? $('table[id*="matchlogs"]').first()
        : $("table.stats_table").first();

    table.find("tbody tr").each((_, tr) => {
      const $tr = $(tr);
      if ($tr.hasClass("spacer") || $tr.hasClass("thead")) return;
      const get = (stat: string) =>
        $tr.find(`[data-stat="${stat}"]`).first().text().trim();
      const comp = get("comp");
      if (!comp.toLowerCase().includes(args.competition.split(" ")[0].toLowerCase()) &&
          !comp.includes(args.competition)) {
        // Premier League pages often say "Premier League"
        if (!/premier/i.test(comp)) return;
      }
      const minutes = num(get("minutes"));
      if (minutes <= 0) return;
      matches.push({
        date: get("date"),
        minutes,
        goals: num(get("goals")),
        assists: num(get("assists")),
        shots: num(get("shots")),
        shots_on_target: num(get("shots_on_target")),
        crosses: num(get("crosses")),
        tackles_won: num(get("tackles_won")),
        interceptions: num(get("interceptions")),
      });
    });

    if (matches.length === 0) {
      throw new Error(
        `No ${args.competition} match rows for ${args.fbrefId} (${args.seasonYear}). Cloudflare or page shape may have blocked parse.`
      );
    }

    return await ctx.runMutation(api.playerMatchLogs.upsert, {
      playerId: args.playerId,
      seasonYear: args.seasonYear,
      competition: args.competition,
      matches,
      source: "fbref",
      sourceExternalId: args.fbrefId,
      seasonId: args.seasonId,
    });
  },
});

/**
 * Scrape player season page → upsert playerSeasonStats (canonical per90).
 * Minimal: pulls standard stats table for the season year.
 */
export const scrapePlayerSeasonStats = internalAction({
  args: {
    playerId: v.id("players"),
    fbrefId: v.string(),
    seasonId: v.id("seasons"),
    seasonYear: v.string(),
    competition: v.string(),
    teamId: v.optional(v.id("teams")),
  },
  handler: async (ctx, args): Promise<Id<"playerSeasonStats">> => {
    const url = `https://fbref.com/en/players/${args.fbrefId}/`;
    const html = await fetchHtml(url);
    const $ = cheerio.load(html);

    // Prefer scout/standard season row matching year
    const yearNeedle = args.seasonYear.slice(0, 4); // "2025"
    let minutes = 0;
    let appearances = 0;
    let goals = 0;
    let assists = 0;
    const raw: Record<string, number> = {};

    $('table[id^="stats_standard"] tbody tr').each((_, tr) => {
      const $tr = $(tr);
      const season = $tr.find('[data-stat="season"]').text();
      const comp = $tr.find('[data-stat="comp"]').text();
      if (!season.includes(yearNeedle)) return;
      if (comp && !/premier/i.test(comp) && args.competition.includes("Premier"))
        return;

      const get = (stat: string) =>
        num($tr.find(`[data-stat="${stat}"]`).first().text());

      minutes = get("minutes") || minutes;
      appearances = get("games") || get("mp") || appearances;
      goals = get("goals");
      assists = get("assists");
      raw.goals = goals;
      raw.assists = assists;
      raw.shots = get("shots");
      raw.shots_on_target = get("shots_on_target");
      raw.npxg = get("npxg");
      raw.xg_assist = get("xg_assist");
      raw.sca = get("sca");
      raw.gca = get("gca");
      raw.progressive_passes = get("progressive_passes");
      raw.progressive_carries = get("progressive_carries");
      raw.tackles = get("tackles");
      raw.tackles_won = get("tackles_won");
      raw.interceptions = get("interceptions");
      raw.blocks = get("blocks");
      raw.clearances = get("clearances");
      raw.touches = get("touches");
      raw.aerials_won = get("aerials_won");
    });

    if (minutes <= 0) {
      throw new Error(
        `No season stats parsed for ${args.fbrefId} ${args.seasonYear}`
      );
    }

    const { normalizeToCanonicalPer90, extractTotals } = await import(
      "../lib/canonicalStats"
    );
    const totals = extractTotals(raw, {
      minutes,
      appearances: appearances || Math.max(1, Math.round(minutes / 90)),
      goals,
      assists,
    });
    const per90 = normalizeToCanonicalPer90(raw, minutes);

    // Height / foot enrichment (best-effort)
    let height: string | undefined;
    let foot: "L" | "R" | "B" | undefined;
    $("p").each((_, p) => {
      const text = $(p).text();
      const hw = text.match(/(\d+)\s*cm/);
      if (hw) height = `${hw[1]}cm`;
      if (/Footed:/i.test(text)) {
        if (/left/i.test(text)) foot = "L";
        else if (/both/i.test(text)) foot = "B";
        else if (/right/i.test(text)) foot = "R";
      }
    });
    if (height || foot) {
      await ctx.runMutation(api.players.update, {
        id: args.playerId,
        ...(height ? { height } : {}),
        ...(foot ? { foot } : {}),
      });
    }

    return await ctx.runMutation(api.playerSeasonStats.upsert, {
      playerId: args.playerId,
      seasonId: args.seasonId,
      teamId: args.teamId,
      competition: args.competition,
      seasonYear: args.seasonYear.includes("/")
        ? args.seasonYear
        : args.seasonYear.replace("-", "/"),
      totals,
      per90,
      source: "fbref",
      sourceExternalId: args.fbrefId,
    });
  },
});

/**
 * Weekly sync: scrape FBRef squad + schedule → current manager + formation mix.
 * Manager name change vs warehouse closes/opens tenures automatically.
 */
export const scrapeTeamStyle = internalAction({
  args: {
    teamId: v.id("teams"),
    seasonId: v.id("seasons"),
    fbrefSquadId: v.string(),
    seasonYear: v.string(),
  },
  handler: async (ctx, args): Promise<{
    managerName: string | null;
    formation: string;
    formationFreq: Record<string, number>;
    style: Record<string, number>;
    tenureChanged: boolean;
    systemId: Id<"systems"> | undefined;
    samples: number;
  }> => {
    const squadRoot = `https://fbref.com/en/squads/${args.fbrefSquadId}/${args.seasonYear}/`;
    const scheduleUrl = `${squadRoot}matchlogs/all_comps/schedule/`;

    let scheduleHtml: string | null = null;
    let squadHtml: string | null = null;
    try {
      scheduleHtml = await fetchHtml(scheduleUrl);
    } catch {
      /* schedule may 403; try root */
    }
    try {
      squadHtml = await fetchHtml(squadRoot);
    } catch {
      if (!scheduleHtml) throw new Error("FBRef squad + schedule unreachable");
    }

    const managerName =
      parseManagerFromHtml(scheduleHtml ?? "") ??
      parseManagerFromHtml(squadHtml ?? "") ??
      undefined;

    const fromSchedule = extractFormationCounts(scheduleHtml ?? "");
    const counts =
      Object.keys(fromSchedule).length > 0
        ? fromSchedule
        : extractFormationCounts(squadHtml ?? "");

    const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const primary = ranked[0]?.[0] ?? "4-3-3";
    const total = ranked.reduce((s, [, n]) => s + n, 0) || 1;

    const result = await ctx.runMutation(api.clubContext.applyDiscoveredContext, {
      teamId: args.teamId,
      seasonId: args.seasonId,
      managerName,
      primaryFormation: primary,
      formationFreq: counts,
      source: "fbref",
      rebuildSystem: true,
    });

    return {
      managerName: managerName ?? null,
      formation: result.primaryFormation,
      formationFreq: result.formationFreq,
      style: result.style,
      tenureChanged: result.tenureChanged,
      systemId: result.systemId,
      samples: total,
    };
  },
});

/**
 * Weekly sync: parse FBRef squad table → upsert players + season profiles (team link).
 * Returns fbref ids so the matchweek job can chain stats/match-log scrapes.
 */
export const scrapeSquadRoster = internalAction({
  args: {
    teamId: v.id("teams"),
    seasonId: v.id("seasons"),
    fbrefSquadId: v.string(),
    seasonYear: v.string(),
  },
  handler: async (ctx, args): Promise<{
    count: number;
    roster: Array<{ playerId: string; fbrefId: string; name: string }>;
  }> => {
    const url = `https://fbref.com/en/squads/${args.fbrefSquadId}/${args.seasonYear}/`;
    const html = await fetchHtml(url);
    const $ = cheerio.load(html);

    const seen = new Map<
      string,
      { name: string; positions: string[]; fbrefId: string }
    >();

    // Standard squad table links: /en/players/{id}/Name
    $("table tbody tr").each((_, tr) => {
      const $tr = $(tr);
      const link = $tr.find('th[data-stat="player"] a, td[data-stat="player"] a').first();
      const href = link.attr("href") ?? "";
      const m = href.match(/\/en\/players\/([a-f0-9]+)\//i);
      if (!m) return;
      const fbrefId = m[1];
      const name = link.text().replace(/\s+/g, " ").trim();
      if (!name) return;
      const posRaw = $tr.find('[data-stat="position"]').text().trim();
      const positions = posRaw
        ? posRaw.split(/[,/]/).map((p) => p.trim()).filter(Boolean)
        : [];
      seen.set(fbrefId, { name, positions, fbrefId });
    });

    const roster: Array<{
      playerId: string;
      fbrefId: string;
      name: string;
    }> = [];

    for (const row of seen.values()) {
      const playerId = await ctx.runMutation(api.players.ensureFromFbref, {
        fbrefId: row.fbrefId,
        name: row.name,
        positions: row.positions.length ? row.positions : ["MF"],
      });
      await ctx.runMutation(api.profiles.ensureTeamLink, {
        playerId,
        seasonId: args.seasonId,
        teamId: args.teamId,
      });
      roster.push({ playerId, fbrefId: row.fbrefId, name: row.name });
    }

    return { count: roster.length, roster };
  },
});

function parseManagerFromHtml(html: string): string | null {
  if (!html) return null;
  const $ = cheerio.load(html);
  // Prefer rendered meta text — FBRef wraps the name in tags after "Manager:"
  const metaText = $("#meta").text() || "";
  const fromText = metaText.match(/Manager:\s*([^\n(]+)/i);
  if (fromText?.[1]) {
    const name = fromText[1].replace(/\s+/g, " ").trim();
    if (name) return name;
  }
  // HTML: Manager:</strong> … <a>Name</a>
  const fromHtml = html.match(
    /Manager:\s*<\/strong>\s*(?:<[^>]*>)*\s*([^<\n(]+)/i
  );
  if (fromHtml?.[1]) {
    const name = fromHtml[1].replace(/\s+/g, " ").trim();
    if (name) return name;
  }
  return null;
}

function extractFormationCounts(html: string): Record<string, number> {
  if (!html) return {};
  const counts: Record<string, number> = {};
  const $ = cheerio.load(html);

  // data-stat="formation" cells on schedule / match logs
  $('[data-stat="formation"]').each((_, el) => {
    const t = $(el).text().trim();
    const f = normalizeFormation(t);
    if (f) counts[f] = (counts[f] ?? 0) + 1;
  });

  // Fallback: "Team (4-2-3-1)" headers / scorebox labels
  if (Object.keys(counts).length === 0) {
    const re = /\(([0-9](?:-[0-9]){1,3})\)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html))) {
      const f = normalizeFormation(m[1]);
      if (f) counts[f] = (counts[f] ?? 0) + 1;
    }
  }

  return counts;
}

function normalizeFormation(raw: string): string | null {
  const t = raw.trim();
  if (!/^\d(?:-\d){1,3}$/.test(t)) return null;
  // Ignore junk like single digits already filtered; keep 4-2-3-1 etc.
  return t;
}


/** Probe: verify the configured FBRef fetch provider returns real HTML. */
export const probeFetch = internalAction({
  args: {
    url: v.optional(v.string()),
  },
  handler: async (_ctx, args) => {
    const url =
      args.url ??
      "https://fbref.com/en/squads/19538871/Manchester-United-Stats";
    const { html, meta } = await fetchFbrefHtml(url);
    const manager =
      html.match(/Manager:\s*([^<\n(]+)/i)?.[1]?.replace(/\s+/g, " ").trim() ??
      null;
    return {
      ...meta,
      manager,
      hasSquadTable: /data-stat="player"/i.test(html),
      snippet: html.slice(0, 200),
    };
  },
});

/** Internal compute: rebuild system after style upsert. */
export const rebuildSystemTask = internalAction({
  args: {
    teamId: v.id("teams"),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args): Promise<Id<"systems">> => {
    return await ctx.runMutation(api.systems.buildFromTeamStyle, args);
  },
});

export const recomputeModelsTask = internalAction({
  args: {
    seasonId: v.id("seasons"),
    competition: v.string(),
    seasonYear: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<{
    upserted: number;
    cohortSize: number;
    competition: string;
  }> => {
    return await ctx.runMutation(api.playerModels.recomputeForCompetition, args);
  },
});
