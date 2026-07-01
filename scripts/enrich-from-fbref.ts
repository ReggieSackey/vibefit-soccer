/**
 * Enrich Players from FBRef Scraping
 * 
 * Scrapes FBRef to get:
 * - Player FBRef IDs
 * - Foot preference (Left/Right/Both)
 * - Detailed positions
 * - Complete per90 statistics
 * 
 * Rate limiting: 7 seconds between requests
 * 
 * Usage:
 *   npx tsx scripts/enrich-from-fbref.ts --dry-run     # Preview
 *   npx tsx scripts/enrich-from-fbref.ts --teams=2     # Test with 2 teams
 *   npx tsx scripts/enrich-from-fbref.ts               # Full enrichment
 */

import * as cheerio from 'cheerio';
import { config } from 'dotenv';
import path from 'path';
import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { FBREF_TEAM_IDS } from '../convex/imports/fbrefTeamMap';
import { normalizeFBRefTeam } from '../convex/imports/teamNameMap';

// Load environment variables
config({ path: path.join(process.cwd(), '.env.local') });

const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL || process.env.CONVEX_URL;

if (!CONVEX_URL) {
  console.error('❌ CONVEX_URL not set');
  process.exit(1);
}

const client = new ConvexHttpClient(CONVEX_URL);

// ============================================================================
// Rate Limiter for FBRef Scraping
// ============================================================================

class FBRefRateLimiter {
  private lastRequestTime = 0;
  private readonly delayMs: number;
  
  constructor(delaySec: number = 7) {
    this.delayMs = delaySec * 1000;
  }
  
  async throttle<T>(fn: () => Promise<T>): Promise<T> {
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequestTime;
    
    if (timeSinceLastRequest < this.delayMs) {
      const waitTime = this.delayMs - timeSinceLastRequest;
      console.log(`   ⏳ Rate limit: waiting ${(waitTime / 1000).toFixed(1)}s...`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
    
    this.lastRequestTime = Date.now();
    return await fn();
  }
}

const rateLimiter = new FBRefRateLimiter(7);

// ============================================================================
// Types
// ============================================================================

interface FBRefPlayerLink {
  name: string;
  fbrefId: string;
  url: string;
}

interface FBRefPlayerData {
  fbrefId: string;
  name: string;
  foot: 'L' | 'R' | 'B' | null;
  positions: string[];
  height: string | null;
  weight: string | null;
  per90Stats: any;
}

// ============================================================================
// Scraping Functions
// ============================================================================

/**
 * Scrape team page to get all player links and IDs
 */
async function scrapeTeamPlayerLinks(teamName: string, teamId: string): Promise<FBRefPlayerLink[]> {
  const slug = teamName
    .replace(/ FC$| AFC$/, '')
    .replace(/&/g, 'and')
    .replace(/\s+/g, '-');
  
  const url = `https://fbref.com/en/squads/${teamId}/2025-2026/${slug}-Stats`;
  
  console.log(`   📥 Fetching ${teamName}...`);
  console.log(`      URL: ${url}`);
  
  const response = await fetch(url);
  
  if (!response.ok) {
    console.error(`      ❌ Failed: ${response.status}`);
    return [];
  }
  
  const html = await response.text();
  const $ = cheerio.load(html);
  
  const playerLinks: FBRefPlayerLink[] = [];
  
  // Find the standard stats table (has player links)
  $('table#stats_standard_9 tbody tr').each((_, row) => {
    const playerCell = $(row).find('th[data-stat="player"]');
    const playerLink = playerCell.find('a');
    
    if (playerLink.length > 0) {
      const href = playerLink.attr('href');
      const playerName = playerLink.text().trim();
      
      if (href) {
        // Extract player ID from URL: /en/players/c17bfb65/Joelinton
        const match = href.match(/\/en\/players\/([a-f0-9]+)\//);
        
        if (match) {
          playerLinks.push({
            name: playerName,
            fbrefId: match[1],
            url: `https://fbref.com${href}`
          });
        }
      }
    }
  });
  
  console.log(`      ✅ Found ${playerLinks.length} players`);
  return playerLinks;
}

/**
 * Scrape individual player page to get detailed data
 */
async function scrapePlayerData(playerUrl: string, fbrefId: string): Promise<FBRefPlayerData | null> {
  const response = await fetch(playerUrl);
  
  if (!response.ok) {
    console.error(`      ❌ Failed to fetch player page: ${response.status}`);
    return null;
  }
  
  const html = await response.text();
  const $ = cheerio.load(html);
  
  // Extract player name
  const name = $('h1[itemprop="name"] span').first().text().trim();
  
  // Extract metadata from the info box
  const metaBox = $('#meta');
  
  // Extract foot preference
  // Look for "Footed: Right" or "Footed: Left"
  let foot: 'L' | 'R' | 'B' | null = null;
  metaBox.find('p').each((_, p) => {
    const text = $(p).text();
    if (text.includes('Footed:')) {
      if (text.includes('Right')) foot = 'R';
      else if (text.includes('Left')) foot = 'L';
      else if (text.includes('Both')) foot = 'B';
    }
  });
  
  // Extract position
  // Look for "Position: FW-MF (CM-WM)"
  let positions: string[] = [];
  metaBox.find('p').each((_, p) => {
    const text = $(p).text();
    if (text.includes('Position:')) {
      const posMatch = text.match(/Position:\s*([A-Z\-,\s]+)/);
      if (posMatch) {
        const posText = posMatch[1].split('(')[0].trim();
        positions = posText.split('-').map(p => p.trim()).filter(p => p);
      }
    }
  });
  
  // Extract height/weight
  let height: string | null = null;
  let weight: string | null = null;
  const heightWeight = metaBox.find('p span[itemprop="height"], p span[itemprop="weight"]');
  heightWeight.each((_, el) => {
    const prop = $(el).attr('itemprop');
    const value = $(el).text().trim();
    if (prop === 'height') height = value;
    if (prop === 'weight') weight = value;
  });
  
  // TODO: Extract per90 stats from tables
  // For now, we'll keep the existing stats from CSV import
  const per90Stats = {};
  
  return {
    fbrefId,
    name,
    foot,
    positions: positions.length > 0 ? positions : [],
    height,
    weight,
    per90Stats
  };
}

// ============================================================================
// Main Enrichment Function
// ============================================================================

interface EnrichmentOptions {
  dryRun: boolean;
  maxTeams?: number;
}

async function enrichFromFBRef(options: EnrichmentOptions) {
  console.log('\n' + '='.repeat(70));
  console.log('🔍 FBREF ENRICHMENT - Player Data Scraping');
  console.log('='.repeat(70));
  console.log(`Mode: ${options.dryRun ? 'DRY RUN' : 'LIVE ENRICHMENT'}`);
  console.log(`Rate limit: 7 seconds between requests`);
  console.log(`Max teams: ${options.maxTeams || 'All (20)'}\n`);
  
  const startTime = Date.now();
  
  // Get season
  const seasons = await client.query(api.seasons.list);
  const season = seasons.find(s => s.year === '2025/2026');
  
  if (!season) {
    throw new Error('2025/2026 season not found');
  }
  
  // Get all teams
  const allTeams = await client.query(api.teams.list);
  let teams = allTeams.filter(t => FBREF_TEAM_IDS[t.name]);
  
  if (options.maxTeams) {
    teams = teams.slice(0, options.maxTeams);
  }
  
  console.log(`📊 Found ${teams.length} teams to process\n`);
  
  // =========================================================================
  // STAGE 1: Scrape Team Pages for Player IDs
  // =========================================================================
  
  console.log('📋 STAGE 1: Scraping team pages for player IDs');
  console.log(`   Processing ${teams.length} teams...\n`);
  
  const playerLinksByTeam = new Map<string, FBRefPlayerLink[]>();
  let totalPlayerLinks = 0;
  
  for (const team of teams) {
    const teamId = FBREF_TEAM_IDS[team.name];
    
    const playerLinks = await rateLimiter.throttle(() =>
      scrapeTeamPlayerLinks(team.name, teamId)
    );
    
    playerLinksByTeam.set(team.name, playerLinks);
    totalPlayerLinks += playerLinks.length;
  }
  
  console.log(`\n   ✅ Scraped ${teams.length} teams, found ${totalPlayerLinks} player links\n`);
  
  // =========================================================================
  // STAGE 2: Match Player Links to Database Players
  // =========================================================================
  
  console.log('🔗 STAGE 2: Matching players to database');
  
  let playersMatched = 0;
  let playersUnmatched = 0;
  const enrichmentTasks: Array<{ playerId: any; playerData: FBRefPlayerLink; team: string }> = [];
  
  for (const [teamName, playerLinks] of playerLinksByTeam.entries()) {
    const team = teams.find(t => t.name === teamName);
    if (!team) continue;
    
    // Get squad from database
    const squad = await client.query(api.teams.getSquad, {
      teamId: team._id,
      seasonId: season._id
    });
    
    for (const playerLink of playerLinks) {
      // Try to match by name
      const dbPlayer = squad.find(p => {
        const pName = p.name?.toLowerCase() || '';
        const linkName = playerLink.name?.toLowerCase() || '';
        
        return pName === linkName ||
               pName.includes(linkName) ||
               linkName.includes(pName);
      });
      
      if (dbPlayer) {
        enrichmentTasks.push({
          playerId: dbPlayer.playerId,
          playerData: playerLink,
          team: teamName
        });
        playersMatched++;
      } else {
        playersUnmatched++;
        console.log(`   ⚠️  No match: ${playerLink.name} (${teamName})`);
      }
    }
  }
  
  console.log(`\n   ✅ Matched: ${playersMatched} players`);
  console.log(`   ⚠️  Unmatched: ${playersUnmatched} players`);
  console.log(`   Match rate: ${((playersMatched / (playersMatched + playersUnmatched)) * 100).toFixed(1)}%\n`);
  
  // =========================================================================
  // STAGE 3: Scrape Individual Player Pages
  // =========================================================================
  
  console.log('👤 STAGE 3: Scraping individual player pages');
  console.log(`   Processing ${enrichmentTasks.length} players...`);
  console.log(`   Estimated time: ~${Math.ceil(enrichmentTasks.length * 7 / 60)} minutes\n`);
  
  let playersEnriched = 0;
  let playersFailed = 0;
  
  for (let i = 0; i < enrichmentTasks.length; i++) {
    const task = enrichmentTasks[i];
    
    console.log(`   [${i + 1}/${enrichmentTasks.length}] ${task.playerData.name} (${task.team})`);
    
    const playerData = await rateLimiter.throttle(() =>
      scrapePlayerData(task.playerData.url, task.playerData.fbrefId)
    );
    
    if (playerData) {
      console.log(`      Foot: ${playerData.foot || 'Unknown'}, Positions: ${playerData.positions.join(', ') || 'None'}`);
      
      if (!options.dryRun) {
        // Update player in database
        const updateData: any = {};
        
        if (playerData.foot) {
          updateData.foot = playerData.foot;
        }
        
        if (playerData.positions.length > 0) {
          updateData.positions = playerData.positions;
        }
        
        // Add FBRef external ID
        const player = await client.query(api.players.get, { id: task.playerId });
        if (player) {
          const existingExternal = player.external || [];
          const hasFBRef = existingExternal.some(e => e.source === 'fbref');
          
          if (!hasFBRef) {
            updateData.external = [
              ...existingExternal,
              {
                source: 'fbref',
                externalId: playerData.fbrefId
              }
            ];
          }
          
          // Update player
          if (Object.keys(updateData).length > 0) {
            await client.mutation(api.players.update, {
              id: task.playerId,
              ...updateData
            });
            console.log(`      ✅ Updated player`);
          }
        }
      } else {
        console.log(`      ℹ️  Would update player`);
      }
      
      playersEnriched++;
    } else {
      console.log(`      ❌ Failed to scrape`);
      playersFailed++;
    }
  }
  
  // Summary
  const duration = Date.now() - startTime;
  
  console.log('\n' + '='.repeat(70));
  console.log(options.dryRun ? '📊 DRY RUN COMPLETE' : '✅ ENRICHMENT COMPLETE');
  console.log('='.repeat(70));
  console.log(`Teams scraped:    ${teams.length}`);
  console.log(`Players found:    ${totalPlayerLinks}`);
  console.log(`Players matched:  ${playersMatched}`);
  console.log(`Players enriched: ${playersEnriched}`);
  console.log(`Players failed:   ${playersFailed}`);
  console.log(`Duration:         ${(duration / 1000 / 60).toFixed(1)} minutes`);
  console.log('='.repeat(70) + '\n');
  
  if (options.dryRun) {
    console.log('ℹ️  This was a DRY RUN - no data was updated');
    console.log('To execute enrichment, run without --dry-run flag\n');
  }
}

// ============================================================================
// CLI
// ============================================================================

async function main() {
  const args = process.argv.slice(2);
  
  const dryRun = args.includes('--dry-run');
  const maxTeamsArg = args.find(arg => arg.startsWith('--teams='));
  const maxTeams = maxTeamsArg ? parseInt(maxTeamsArg.split('=')[1]) : undefined;
  
  try {
    await enrichFromFBRef({ dryRun, maxTeams });
  } catch (error) {
    console.error('\n❌ Enrichment failed:', error);
    process.exit(1);
  }
}

main();

