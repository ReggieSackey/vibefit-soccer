/**
 * TEST: Import Profile for Single Player
 * Tests Script 6 logic on just Bukayo Saka to validate ALL fixes
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import {
  logWithTime,
  formatDuration,
  delay,
  RATE_LIMITS,
  getTeamVariants,
  parseFloatSafe,
  parseIntSafe,
} from './import-utils';
import * as cheerio from 'cheerio';
import axios from 'axios';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

interface PlayerStats {
  totals: {
    minutes: number;
    appearances: number;
    goals: number;
    assists: number;
    yellowCards: number;
    redCards: number;
    shots: number;
    shotsOnTarget: number;
    xG: number;
    npxG: number;
    passes: number;
    passesCompleted: number;
    progressivePasses: number;
    keyPasses: number;
    tackles: number;
    interceptions: number;
    blocks: number;
    clearances: number;
    touches: number;
    dribbles: number;
    progressiveCarries: number;
    sca: number;
    gca: number;
  };
  per90: {
    goals: number;
    assists: number;
    shots: number;
    shotsOnTarget: number;
    xG: number;
    passes: number;
    passCompletion: number;
    progressivePasses: number;
    tackles: number;
    interceptions: number;
    touches: number;
    dribbles: number;
    sca: number;
    gca: number;
  };
}

async function scrapeAdvancedPlayerStats(
  fbrefId: string,
  canonicalTeamName: string
): Promise<PlayerStats | null> {
  const url = `https://fbref.com/en/players/${fbrefId}/all_comps/`;

  try {
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      },
      timeout: 60000,
    });

    const html = response.data;
    const $ = cheerio.load(html);

    const stats: PlayerStats = {
      totals: {
        minutes: 0, appearances: 0, goals: 0, assists: 0,
        yellowCards: 0, redCards: 0, shots: 0, shotsOnTarget: 0,
        xG: 0, npxG: 0, passes: 0, passesCompleted: 0,
        progressivePasses: 0, keyPasses: 0, tackles: 0,
        interceptions: 0, blocks: 0, clearances: 0,
        touches: 0, dribbles: 0, progressiveCarries: 0,
        sca: 0, gca: 0,
      },
      per90: {
        goals: 0, assists: 0, shots: 0, shotsOnTarget: 0,
        xG: 0, passes: 0, passCompletion: 0,
        progressivePasses: 0, tackles: 0, interceptions: 0,
        touches: 0, dribbles: 0, sca: 0, gca: 0,
      },
    };

    const teamVariants = getTeamVariants(canonicalTeamName);

    // STANDARD STATS
    $('table[id^="stats_standard_expanded"] tbody tr').each((_, row) => {
      const $row = $(row);
      const yearId = $row.find('[data-stat="year_id"]').text().trim();

      if (yearId.includes('2025-2026')) {
        const team = $row.find('[data-stat="team"] a').text().trim();
        if (teamVariants.some((variant) => team.includes(variant))) {
          stats.totals.minutes = parseIntSafe($row.find('[data-stat="minutes"]').text().replace(/,/g, ''));
          stats.totals.appearances = parseIntSafe($row.find('[data-stat="games"]').text());
          stats.totals.goals = parseIntSafe($row.find('[data-stat="goals"]').text());
          stats.totals.assists = parseIntSafe($row.find('[data-stat="assists"]').text());
          stats.totals.yellowCards = parseIntSafe($row.find('[data-stat="cards_yellow"]').text());
          stats.totals.redCards = parseIntSafe($row.find('[data-stat="cards_red"]').text());
          stats.totals.xG = parseFloatSafe($row.find('[data-stat="xg"]').text());
          stats.totals.npxG = parseFloatSafe($row.find('[data-stat="npxg"]').text());
          stats.per90.goals = parseFloatSafe($row.find('[data-stat="goals_per90"]').text());
          stats.per90.assists = parseFloatSafe($row.find('[data-stat="assists_per90"]').text());
          stats.per90.xG = parseFloatSafe($row.find('[data-stat="xg_per90"]').text());
        }
      }
    });

    // SHOOTING STATS
    $('table[id^="stats_shooting_expanded"] tbody tr').each((_, row) => {
      const $row = $(row);
      const yearId = $row.find('[data-stat="year_id"]').text().trim();
      if (yearId.includes('2025-2026')) {
        const team = $row.find('[data-stat="team"] a').text().trim();
        if (teamVariants.some((variant) => team.includes(variant))) {
          stats.totals.shots = parseIntSafe($row.find('[data-stat="shots"]').text());
          stats.totals.shotsOnTarget = parseIntSafe($row.find('[data-stat="shots_on_target"]').text());
          stats.per90.shots = parseFloatSafe($row.find('[data-stat="shots_per90"]').text());
          stats.per90.shotsOnTarget = parseFloatSafe($row.find('[data-stat="shots_on_target_per90"]').text());
        }
      }
    });

    // PASSING STATS - CRITICAL FIX HERE
    $('table[id^="stats_passing_expanded"] tbody tr').each((_, row) => {
      const $row = $(row);
      const yearId = $row.find('[data-stat="year_id"]').text().trim();
      if (yearId.includes('2025-2026')) {
        const team = $row.find('[data-stat="team"] a').text().trim();
        if (teamVariants.some((variant) => team.includes(variant))) {
          stats.totals.passes = parseIntSafe($row.find('[data-stat="passes"]').text());
          stats.totals.passesCompleted = parseIntSafe($row.find('[data-stat="passes_completed"]').text());
          
          // FIX #1: Use progressive_passes (NOT passes_progressive)
          stats.totals.progressivePasses = parseIntSafe($row.find('[data-stat="progressive_passes"]').text());
          
          stats.totals.keyPasses = parseIntSafe($row.find('[data-stat="assisted_shots"]').text());
          const passPct = parseFloatSafe($row.find('[data-stat="passes_pct"]').text());
          stats.per90.passCompletion = passPct / 100;
        }
      }
    });

    // DEFENSE STATS
    $('table[id^="stats_defense_expanded"] tbody tr').each((_, row) => {
      const $row = $(row);
      const yearId = $row.find('[data-stat="year_id"]').text().trim();
      if (yearId.includes('2025-2026')) {
        const team = $row.find('[data-stat="team"] a').text().trim();
        if (teamVariants.some((variant) => team.includes(variant))) {
          stats.totals.tackles = parseIntSafe($row.find('[data-stat="tackles"]').text());
          stats.totals.interceptions = parseIntSafe($row.find('[data-stat="interceptions"]').text());
          stats.totals.blocks = parseIntSafe($row.find('[data-stat="blocks"]').text());
          stats.totals.clearances = parseIntSafe($row.find('[data-stat="clearances"]').text());
        }
      }
    });

    // POSSESSION STATS - DRIBBLES HERE
    $('table[id^="stats_possession_expanded"] tbody tr').each((_, row) => {
      const $row = $(row);
      const yearId = $row.find('[data-stat="year_id"]').text().trim();
      if (yearId.includes('2025-2026')) {
        const team = $row.find('[data-stat="team"] a').text().trim();
        if (teamVariants.some((variant) => team.includes(variant))) {
          stats.totals.touches = parseIntSafe($row.find('[data-stat="touches"]').text());
          stats.totals.dribbles = parseIntSafe($row.find('[data-stat="take_ons_won"]').text());
          stats.totals.progressiveCarries = parseIntSafe($row.find('[data-stat="progressive_carries"]').text());
        }
      }
    });

    // GCA STATS
    $('table[id^="stats_gca_expanded"] tbody tr').each((_, row) => {
      const $row = $(row);
      const yearId = $row.find('[data-stat="year_id"]').text().trim();
      if (yearId.includes('2025-2026')) {
        const team = $row.find('[data-stat="team"] a').text().trim();
        if (teamVariants.some((variant) => team.includes(variant))) {
          stats.totals.sca = parseIntSafe($row.find('[data-stat="sca"]').text());
          stats.totals.gca = parseIntSafe($row.find('[data-stat="gca"]').text());
          stats.per90.sca = parseFloatSafe($row.find('[data-stat="sca_per90"]').text());
          stats.per90.gca = parseFloatSafe($row.find('[data-stat="gca_per90"]').text());
        }
      }
    });

    await delay(RATE_LIMITS.fbref);

    // FIX #2: CALCULATE MISSING PER90 STATS
    const mins90 = stats.totals.minutes / 90;

    if (mins90 > 0) {
      // Only calculate if not already provided by FBRef
      if (stats.per90.passes === 0) {
        stats.per90.passes = stats.totals.passes / mins90;
      }
      if (stats.per90.progressivePasses === 0) {
        stats.per90.progressivePasses = stats.totals.progressivePasses / mins90;
      }
      if (stats.per90.tackles === 0) {
        stats.per90.tackles = stats.totals.tackles / mins90;
      }
      if (stats.per90.interceptions === 0) {
        stats.per90.interceptions = stats.totals.interceptions / mins90;
      }
      if (stats.per90.touches === 0) {
        stats.per90.touches = stats.totals.touches / mins90;
      }
      if (stats.per90.dribbles === 0) {
        stats.per90.dribbles = stats.totals.dribbles / mins90;
      }
    }

    return stats;
  } catch (error: any) {
    console.log(`   ⚠️  Failed to scrape stats: ${error.message}`);
    await delay(RATE_LIMITS.fbref);
    return null;
  }
}

async function testSakaProfile() {
  const startTime = Date.now();

  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🧪 TEST: Single Player Profile (Bukayo Saka)');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');

  try {
    // Get season
    const season = await client.query(api.seasons.getByYearComp, {
      year: '2025/2026',
      comp: 'Premier League',
    });

    // Get Arsenal team
    const teams: any[] = await client.query(api.teams.list);
    const arsenal = teams.find((t: any) => t.name === 'Arsenal');

    // Get Saka
    const players: any[] = await client.query(api.players.list);
    const saka = players.find((p: any) => p.name === 'Bukayo Saka');

    if (!saka) {
      throw new Error('Bukayo Saka not found!');
    }

    console.log(`✅ Player: ${saka.name} (${saka._id})`);

    const fbrefExternal = saka.external?.find((e: any) => e.source === 'fbref');
    const fbrefId = fbrefExternal.externalId;
    console.log(`✅ FBRef ID: ${fbrefId}`);
    console.log('');

    // Scrape stats
    console.log('   📥 Scraping stats...');
    const stats = await scrapeAdvancedPlayerStats(fbrefId, arsenal.name);

    if (!stats) {
      throw new Error('Failed to scrape stats!');
    }

    console.log('');
    console.log('📊 Stats Preview:');
    console.log('   TOTALS:');
    console.log(`      Minutes: ${stats.totals.minutes}`);
    console.log(`      Goals: ${stats.totals.goals}`);
    console.log(`      Assists: ${stats.totals.assists}`);
    console.log(`      xG: ${stats.totals.xG.toFixed(2)}`);
    console.log(`      Progressive Passes: ${stats.totals.progressivePasses} (FIX #1)`);
    console.log(`      Dribbles: ${stats.totals.dribbles}`);
    console.log(`      Touches: ${stats.totals.touches}`);
    console.log('');
    console.log('   PER90:');
    console.log(`      Goals: ${stats.per90.goals.toFixed(2)}`);
    console.log(`      Assists: ${stats.per90.assists.toFixed(2)}`);
    console.log(`      xG: ${stats.per90.xG.toFixed(2)}`);
    console.log(`      Passes: ${stats.per90.passes.toFixed(2)} (FIX #2 - calculated)`);
    console.log(`      Progressive Passes: ${stats.per90.progressivePasses.toFixed(2)} (FIX #2)`);
    console.log(`      Dribbles: ${stats.per90.dribbles.toFixed(2)} (FIX #2 - calculated)`);
    console.log(`      Touches: ${stats.per90.touches.toFixed(2)} (FIX #2 - calculated)`);
    console.log('');

    // Validate fixes
    const errors: string[] = [];

    if (stats.totals.progressivePasses === 0) {
      errors.push('❌ Progressive passes is 0 (FIX #1 failed)');
    } else {
      console.log(`✅ FIX #1: Progressive passes = ${stats.totals.progressivePasses}`);
    }

    if (stats.totals.dribbles > 0 && stats.per90.dribbles === 0) {
      errors.push('❌ Dribbles per90 is 0 despite having totals (FIX #2 failed)');
    } else {
      console.log(`✅ FIX #2: Dribbles per90 = ${stats.per90.dribbles.toFixed(2)}`);
    }

    if (stats.totals.passes > 0 && stats.per90.passes === 0) {
      errors.push('❌ Passes per90 is 0 despite having totals (FIX #2 failed)');
    } else {
      console.log(`✅ FIX #2: Passes per90 = ${stats.per90.passes.toFixed(2)}`);
    }

    console.log('');

    if (errors.length > 0) {
      console.log('❌ VALIDATION FAILED:');
      errors.forEach(e => console.log(`   ${e}`));
      console.log('');
      return false;
    }

    console.log('✅ ALL FIXES VALIDATED!');
    console.log('');

    // Create profile
    console.log('   💾 Creating profile...');
    const profileId = await client.mutation(api.profiles.create, {
      playerId: saka._id,
      seasonId: season._id,
      teamId: arsenal._id,
      metrics: {
        totals: {
          minutes: stats.totals.minutes,
          appearances: stats.totals.appearances,
          goals: stats.totals.goals,
          assists: stats.totals.assists,
          additional: {
            yellowCards: stats.totals.yellowCards,
            redCards: stats.totals.redCards,
            shots: stats.totals.shots,
            shotsOnTarget: stats.totals.shotsOnTarget,
            xG: stats.totals.xG,
            npxG: stats.totals.npxG,
            passes: stats.totals.passes,
            passesCompleted: stats.totals.passesCompleted,
            progressivePasses: stats.totals.progressivePasses,
            keyPasses: stats.totals.keyPasses,
            tackles: stats.totals.tackles,
            interceptions: stats.totals.interceptions,
            blocks: stats.totals.blocks,
            clearances: stats.totals.clearances,
            touches: stats.totals.touches,
            dribbles: stats.totals.dribbles,
            progressiveCarries: stats.totals.progressiveCarries,
            sca: stats.totals.sca,
            gca: stats.totals.gca,
          },
        },
        per90: {
          goals: stats.per90.goals,
          assists: stats.per90.assists,
          additional: {
            shots: stats.per90.shots,
            shotsOnTarget: stats.per90.shotsOnTarget,
            xG: stats.per90.xG,
            passes: stats.per90.passes,
            passCompletion: stats.per90.passCompletion,
            progressivePasses: stats.per90.progressivePasses,
            tackles: stats.per90.tackles,
            interceptions: stats.per90.interceptions,
            touches: stats.per90.touches,
            dribbles: stats.per90.dribbles,
            sca: stats.per90.sca,
            gca: stats.per90.gca,
          },
        },
      },
    });

    console.log(`   ✅ Profile created: ${profileId}`);

    const duration = (Date.now() - startTime) / 1000;
    console.log('');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  ✅ TEST COMPLETE!');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');
    console.log(`   Runtime: ${formatDuration(duration)}`);
    console.log('');

    return true;
  } catch (error) {
    console.error('');
    console.error('❌ ERROR:', error);
    console.error('');
    return false;
  }
}

testSakaProfile()
  .then((success) => {
    process.exit(success ? 0 : 1);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });

