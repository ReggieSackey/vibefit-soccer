/**
 * TEST: Import Tactics for Single Team
 * Tests Script 4 logic on just Arsenal
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import {
  logWithTime,
  formatDuration,
  delay,
  RATE_LIMITS,
  parseFloatSafe,
  parseIntSafe,
} from './import-utils';
import * as cheerio from 'cheerio';
import axios from 'axios';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

// Copy the exact same logic from import-4-tactics.ts
const COMPETITIONS = [
  { name: 'Premier League', id: 'c9', weight: 1.0 },
  { name: 'Champions League', id: 'c8', weight: 0.9 },
  { name: 'Europa League', id: 'c18', weight: 0.8 },
  { name: 'EFL Cup', id: 'c690', weight: 0.5 },
  { name: 'FA Cup', id: 'c13', weight: 0.6 },
];

const DEFAULT_ROLES_MAP: Record<string, any[]> = {
  '4-3-3': [
    { id: 'lcb', position: 'CB', label: 'LCB', keyAttributes: [], defaultX: 0.2, defaultY: 0.35 },
    { id: 'rcb', position: 'CB', label: 'RCB', keyAttributes: [], defaultX: 0.2, defaultY: 0.65 },
    { id: 'lb', position: 'LB', label: 'LB', keyAttributes: [], defaultX: 0.3, defaultY: 0.1 },
    { id: 'rb', position: 'RB', label: 'RB', keyAttributes: [], defaultX: 0.3, defaultY: 0.9 },
    { id: 'cdm', position: 'DM', label: 'CDM', keyAttributes: [], defaultX: 0.4, defaultY: 0.5 },
    { id: 'lcm', position: 'CM', label: 'LCM', keyAttributes: [], defaultX: 0.5, defaultY: 0.35 },
    { id: 'rcm', position: 'CM', label: 'RCM', keyAttributes: [], defaultX: 0.5, defaultY: 0.65 },
    { id: 'lw', position: 'LW', label: 'LW', keyAttributes: [], defaultX: 0.7, defaultY: 0.1 },
    { id: 'rw', position: 'RW', label: 'RW', keyAttributes: [], defaultX: 0.7, defaultY: 0.9 },
    { id: 'st', position: 'ST', label: 'ST', keyAttributes: [], defaultX: 0.8, defaultY: 0.5 },
  ],
};

interface CompetitionData {
  competition: string;
  competitionId: string;
  matches: number;
  weight: number;
  stats: Record<string, number | undefined>;
  incomplete: string[];
  inferredStats: string[];
  dataQuality: 'complete' | 'partial_inferred';
}

interface InferenceRatios {
  [key: string]: number;
}

function normalizeToZeroOne(value: number, max: number): number {
  if (max === 0) return 0;
  return Math.min(1, value / max);
}

async function scrapeCompetitionStats(
  fbrefId: string,
  competitionId: string,
  competitionName: string,
  category: string,
  weight: number
): Promise<CompetitionData | null> {
  const url = `https://fbref.com/en/squads/${fbrefId}/2025-2026/matchlogs/${competitionId}/${category}/`;

  try {
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      },
      timeout: 60000,
    });

    if (response.status !== 200) {
      await delay(RATE_LIMITS.fbref);
      return null;
    }

    const html = response.data;
    const $ = cheerio.load(html);

    const matches = $('table[id^="matchlogs_for"] tbody tr').length;
    if (matches === 0) {
      await delay(RATE_LIMITS.fbref);
      return null;
    }

    const stats: any = {};
    const incomplete: string[] = [];

    $('table[id^="matchlogs_for"] tfoot tr td[data-stat]').each((_, cell) => {
      const $cell = $(cell);
      const stat = $cell.attr('data-stat');
      const value = $cell.text().trim();

      if (stat && value !== '') {
        const numValue = parseFloat(value.replace(/,/g, ''));
        if (!isNaN(numValue)) {
          stats[stat] = numValue;
        }
        if ($cell.hasClass('incomplete')) {
          incomplete.push(stat);
          stats[stat] = undefined;
        }
      }
    });

    await delay(RATE_LIMITS.fbref);

    return {
      competition: competitionName,
      competitionId,
      matches,
      weight,
      stats,
      incomplete,
      inferredStats: [],
      dataQuality: incomplete.length === 0 ? 'complete' : 'complete',
    };
  } catch (error: any) {
    console.log(`         ⚠️  Failed to scrape ${competitionName} ${category}: ${error.message}`);
    await delay(RATE_LIMITS.fbref);
    return null;
  }
}

async function scrapeAllCompetitions(fbrefId: string, category: string): Promise<CompetitionData[]> {
  const results: CompetitionData[] = [];

  for (const comp of COMPETITIONS) {
    const data = await scrapeCompetitionStats(fbrefId, comp.id, comp.name, category, comp.weight);
    if (data) {
      results.push(data);
    }
  }

  return results;
}

function calculateInferenceRatios(competitionData: CompetitionData[], category: string): InferenceRatios {
  const ratios: InferenceRatios = {};
  const complete = competitionData.filter((c) => c.incomplete.length === 0);

  if (complete.length === 0) {
    return ratios;
  }

  if (category === 'shooting') {
    let totalShots = 0, totalXg = 0, totalNpxg = 0;

    for (const comp of complete) {
      const w = comp.matches * comp.weight;
      totalShots += (comp.stats.shots || 0) * w;
      totalXg += (comp.stats.xg || 0) * w;
      totalNpxg += (comp.stats.npxg || 0) * w;
    }

    ratios.xg_per_shot = totalShots > 0 ? totalXg / totalShots : 0;
    ratios.npxg_per_shot = totalShots > 0 ? totalNpxg / totalShots : 0;
  }

  if (category === 'gca') {
    let totalTouches = 0, totalSca = 0, totalGca = 0, totalScaLive = 0, totalTakeOns = 0;

    for (const comp of complete) {
      const w = comp.matches * comp.weight;
      const touches = comp.stats.touches || comp.stats.passes || 1000;
      totalTouches += touches * w;
      totalSca += (comp.stats.sca || 0) * w;
      totalGca += (comp.stats.gca || 0) * w;
      totalScaLive += (comp.stats.sca_passes_live || 0) * w;
      totalTakeOns += (comp.stats.sca_take_ons || 0) * w;
    }

    ratios.sca_per_touch = totalTouches > 0 ? totalSca / totalTouches : 0;
    ratios.gca_per_sca = totalSca > 0 ? totalGca / totalSca : 0;
    ratios.sca_passes_live_portion = totalSca > 0 ? totalScaLive / totalSca : 0.7;
    ratios.sca_take_ons_portion = totalSca > 0 ? totalTakeOns / totalSca : 0.15;
  }

  return ratios;
}

function inferMissingStats(competitionData: CompetitionData[], ratios: InferenceRatios, category: string): CompetitionData[] {
  return competitionData.map((comp) => {
    if (comp.incomplete.length === 0) {
      return comp;
    }

    const inferred = JSON.parse(JSON.stringify(comp));
    const inferredList: string[] = [];

    if (category === 'shooting') {
      if (comp.stats.xg === undefined && comp.stats.shots && ratios.xg_per_shot) {
        inferred.stats.xg = comp.stats.shots * ratios.xg_per_shot;
        inferredList.push('xg');
      }
      if (comp.stats.npxg === undefined && comp.stats.shots && ratios.npxg_per_shot) {
        inferred.stats.npxg = comp.stats.shots * ratios.npxg_per_shot;
        inferredList.push('npxg');
      }
    }

    if (category === 'gca') {
      if (comp.stats.sca === undefined && ratios.sca_per_touch) {
        const touches = comp.stats.touches || comp.stats.passes || 0;
        if (touches > 0) {
          inferred.stats.sca = touches * ratios.sca_per_touch;
          inferredList.push('sca');
        }
      }
      if (comp.stats.gca === undefined && inferred.stats.sca && ratios.gca_per_sca) {
        inferred.stats.gca = inferred.stats.sca * ratios.gca_per_sca;
        inferredList.push('gca');
      }
      if (comp.stats.sca_passes_live === undefined && inferred.stats.sca && ratios.sca_passes_live_portion) {
        inferred.stats.sca_passes_live = inferred.stats.sca * ratios.sca_passes_live_portion;
        inferredList.push('sca_passes_live');
      }
      if (comp.stats.sca_take_ons === undefined && inferred.stats.sca && ratios.sca_take_ons_portion) {
        inferred.stats.sca_take_ons = inferred.stats.sca * ratios.sca_take_ons_portion;
        inferredList.push('sca_take_ons');
      }
    }

    if (inferredList.length > 0) {
      inferred.inferredStats = inferredList;
      inferred.dataQuality = 'partial_inferred';
    }

    return inferred;
  });
}

function createWeightedComposite(competitionData: CompetitionData[]): Record<string, number> {
  const composite: any = {};
  const weights: any = {};

  for (const comp of competitionData) {
    const matchWeight = comp.matches * comp.weight;

    for (const [stat, value] of Object.entries(comp.stats)) {
      if (value !== undefined && typeof value === 'number') {
        composite[stat] = (composite[stat] || 0) + value * matchWeight;
        weights[stat] = (weights[stat] || 0) + matchWeight;
      }
    }
  }

  for (const stat in composite) {
    if (weights[stat] > 0) {
      composite[stat] = composite[stat] / weights[stat];
    }
  }

  return composite;
}

async function scrapeFormationFrequency(fbrefId: string): Promise<{ primary: string; inPossession: string; outOfPossession: string }> {
  console.log('   🔍 Scraping formation frequency...');
  const url = `https://fbref.com/en/squads/${fbrefId}/2025-2026/matchlogs/all_comps/schedule/`;

  try {
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      },
      timeout: 60000,
    });

    const html = response.data;
    const $ = cheerio.load(html);
    const formations: Record<string, number> = {};

    $('table[id^="matchlogs_for"] tbody tr').each((_, row) => {
      const formation = $(row).find('[data-stat="formation"]').text().trim();
      if (formation && formation.match(/^\d-\d-\d/)) {
        formations[formation] = (formations[formation] || 0) + 1;
      }
    });

    await delay(RATE_LIMITS.fbref);

    const sorted = Object.entries(formations).sort((a, b) => b[1] - a[1]);
    const primary = sorted[0]?.[0] || '4-3-3';

    console.log(`      Primary: ${primary} (${formations[primary] || 0} times)`);

    return {
      primary,
      inPossession: primary,
      outOfPossession: primary,
    };
  } catch (error: any) {
    console.log(`      ⚠️  Formation scraping failed: ${error.message}`);
    await delay(RATE_LIMITS.fbref);
    return {
      primary: '4-3-3',
      inPossession: '4-3-3',
      outOfPossession: '4-3-3',
    };
  }
}

async function calculateDetailedSliders(fbrefId: string) {
  console.log('   📥 Scraping per-competition tactical data...');

  const defenseComps = await scrapeAllCompetitions(fbrefId, 'defense');
  const shootingComps = await scrapeAllCompetitions(fbrefId, 'shooting');
  const passingComps = await scrapeAllCompetitions(fbrefId, 'passing');
  const passingTypesComps = await scrapeAllCompetitions(fbrefId, 'passing_types');
  const gcaComps = await scrapeAllCompetitions(fbrefId, 'gca');
  const possessionComps = await scrapeAllCompetitions(fbrefId, 'possession');

  console.log(`      ✅ Scraped ${shootingComps.length} competitions for each category`);

  const shootingRatios = calculateInferenceRatios(shootingComps, 'shooting');
  const gcaRatios = calculateInferenceRatios(gcaComps, 'gca');

  const shootingComplete = inferMissingStats(shootingComps, shootingRatios, 'shooting');
  const gcaComplete = inferMissingStats(gcaComps, gcaRatios, 'gca');

  const defense = createWeightedComposite(defenseComps);
  const shooting = createWeightedComposite(shootingComplete);
  const passing = createWeightedComposite(passingComps);
  const passingTypes = createWeightedComposite(passingTypesComps);
  const gca = createWeightedComposite(gcaComplete);
  const possession = createWeightedComposite(possessionComps);

  const attackingThirdRatio = defense.tackles_att_3rd && defense.tackles ? defense.tackles_att_3rd / defense.tackles : 0;
  const restDefenseRisk = Math.min(1, attackingThirdRatio * 2);

  const sliders: any = {
    press: 0.5,
    directness: 0.5,
    width: 0.5,
    restDefenseRisk,

    pressing: {
      high: defense.tackles_att_3rd && defense.tackles ? defense.tackles_att_3rd / defense.tackles : 0,
      mid: defense.tackles_mid_3rd && defense.tackles ? defense.tackles_mid_3rd / defense.tackles : 0,
      low: defense.tackles_def_3rd && defense.tackles ? defense.tackles_def_3rd / defense.tackles : 0,
      success: defense.tackles_won && defense.tackles ? defense.tackles_won / defense.tackles : 0,
    },

    attack: {
      shotVolume: normalizeToZeroOne(shooting.shots || 0, 200),
      shotQuality: shooting.xg && shooting.shots ? Math.min(1, (shooting.xg / shooting.shots) * 5) : 0,
      accuracy: shooting.shots_on_target_pct ? Math.min(1, shooting.shots_on_target_pct / 100) : 0,
      xG: normalizeToZeroOne(shooting.xg || 0, 30),
      crosses: normalizeToZeroOne(passingTypes.crosses || 0, 200),
      throughBalls: normalizeToZeroOne(passingTypes.through_balls || 0, 20),
    },

    buildup: {
      passCompletion: passing.passes_pct ? Math.min(1, passing.passes_pct / 100) : 0,
      totalPasses: normalizeToZeroOne(passing.passes || 0, 7000),
      progressive: normalizeToZeroOne(passing.passes_progressive_distance || 0, 15000),
      longPasses: normalizeToZeroOne(passing.passes_long || 0, 100),
      intoFinalThird: normalizeToZeroOne(passing.passes_into_final_third || 0, 500),
      intoPenaltyArea: normalizeToZeroOne(passing.passes_into_penalty_area || 0, 200),
    },

    creativity: {
      sca: normalizeToZeroOne(gca.sca || 0, 150),
      gca: normalizeToZeroOne(gca.gca || 0, 30),
      scaPasses: normalizeToZeroOne(gca.sca_passes_live || 0, 100),
      scaDribbles: normalizeToZeroOne(gca.sca_take_ons || 0, 30),
    },

    defense: {
      tackles: normalizeToZeroOne(defense.tackles || 0, 300),
      tacklesWon: normalizeToZeroOne(defense.tackles_won || 0, 200),
      blocks: normalizeToZeroOne(defense.blocks || 0, 150),
      interceptions: normalizeToZeroOne(defense.interceptions || 0, 200),
      clearances: normalizeToZeroOne(defense.clearances || 0, 300),
    },

    possession: {
      avgPossession: possession.possession ? Math.min(1, possession.possession / 100) : 0,
      touches: normalizeToZeroOne(possession.touches || 0, 8000),
      touchesDefPen: normalizeToZeroOne(possession.touches_def_pen_area || 0, 200),
      touchesAttPen: normalizeToZeroOne(possession.touches_att_pen_area || 0, 300),
    },

    _meta: {
      competitionBreakdown: {
        defense: defenseComps,
        shooting: shootingComplete,
        passing: passingComps,
        passingTypes: passingTypesComps,
        gca: gcaComplete,
        possession: possessionComps,
      },
      inferenceRatios: {
        shooting: shootingRatios,
        gca: gcaRatios,
      },
      composite: {
        defense,
        shooting,
        passing,
        passingTypes,
        gca,
        possession,
      },
    },
  };

  sliders.press = Math.min(1, (sliders.pressing.high * 1.5 + sliders.pressing.mid) / 2);
  sliders.width = sliders.attack.crosses;
  sliders.directness = passing.passes_long && passing.passes ? Math.min(1, (passing.passes_long / passing.passes) * 3) : 0.5;

  console.log(`   📊 Composite: xG=${shooting.xg?.toFixed(2) || 0}, SCA=${gca.sca?.toFixed(0) || 0}, Press=${sliders.press.toFixed(2)}`);

  return {
    sliders,
    competitionBreakdown: {
      defense: defenseComps,
      shooting: shootingComplete,
      passing: passingComps,
      passingTypes: passingTypesComps,
      gca: gcaComplete,
      possession: possessionComps,
    },
    inferenceRatios: {
      shooting: shootingRatios,
      gca: gcaRatios,
    },
    composite: {
      defense,
      shooting,
      passing,
      passingTypes,
      gca,
      possession,
    },
  };
}

async function testArsenalTactic() {
  const startTime = Date.now();

  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🧪 TEST: Single Team Tactic Import (Arsenal)');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');

  try {
    // Get season
    const season = await client.query(api.seasons.getByYearComp, {
      year: '2025/2026',
      comp: 'Premier League',
    });

    if (!season) {
      throw new Error('Season not found!');
    }

    console.log(`✅ Season: ${season._id}`);

    // Get Arsenal team
    const teams: any[] = await client.query(api.teams.list);
    const arsenal = teams.find((t: any) => t.name === 'Arsenal');

    if (!arsenal) {
      throw new Error('Arsenal not found!');
    }

    console.log(`✅ Team: ${arsenal.name} (${arsenal._id})`);

    // Get FBRef ID
    const fbrefExternal = arsenal.external?.find((e: any) => e.source === 'fbref');
    if (!fbrefExternal) {
      throw new Error('No FBRef ID for Arsenal!');
    }

    const fbrefId = fbrefExternal.externalId;
    console.log(`✅ FBRef ID: ${fbrefId}`);
    console.log('');

    // Scrape formations
    const formations = await scrapeFormationFrequency(fbrefId);

    // Calculate tactics
    const tacticData = await calculateDetailedSliders(fbrefId);

    console.log('');
    console.log('📊 Tactic Data Preview:');
    console.log(`   Formation: ${formations.primary}`);
    console.log(`   xG (composite): ${tacticData.composite.shooting.xg?.toFixed(2)}`);
    console.log(`   SCA (composite): ${tacticData.composite.gca.sca?.toFixed(0)}`);
    console.log(`   Press: ${tacticData.sliders.press.toFixed(2)}`);
    console.log(`   Competitions scraped: ${tacticData.competitionBreakdown.shooting.length}`);
    console.log('');

    // Create tactic
    console.log('   ⚽ Creating tactic...');
    const roles = DEFAULT_ROLES_MAP[formations.primary] || DEFAULT_ROLES_MAP['4-3-3'];

    const tacticId = await client.mutation(api.tactics.create, {
      name: `${arsenal.name} 2025/26`,
      teamId: arsenal._id,
      formation: formations.primary,
      inPossessionShape: formations.inPossession,
      outOfPossessionShape: formations.outOfPossession,
      roles,
      sliders: tacticData.sliders,
    });

    console.log(`   ✅ Tactic created: ${tacticId}`);

    const duration = (Date.now() - startTime) / 1000;
    console.log('');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  ✅ TEST COMPLETE!');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');
    console.log(`   Runtime: ${formatDuration(duration)}`);
    console.log('');

    return tacticId;
  } catch (error) {
    console.error('');
    console.error('❌ ERROR:', error);
    console.error('');
    throw error;
  }
}

testArsenalTactic()
  .then((tacticId) => {
    console.log(`✅ Success! Tactic ID: ${tacticId}\n`);
    process.exit(0);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });

