/**
 * SCRIPT 5: Import Players
 * 
 * Purpose: Create player records (metadata only, no stats yet)
 * Dependencies: Teams + Seasons (scripts 1 & 2)
 * Output: ~500 player records
 * Runtime: ~5-10 minutes
 * 
 * Note: This script creates player records with basic metadata.
 * Stats are imported separately by Script 6 (import-6-profiles.ts)
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import {
  logWithTime,
  formatDuration,
  delay,
  RATE_LIMITS,
  getTeamVariants,
  progressBar,
  extractFbrefId,
} from './import-utils';
import * as fs from 'fs';
import * as path from 'path';
import * as cheerio from 'cheerio';
import axios from 'axios';
import { config } from 'dotenv';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

// ============================================================================
// CONFIGURATION
// ============================================================================

const SEASON_NAME = '2025/2026';
const DRY_RUN = process.argv.includes('--dry-run');

// ============================================================================
// INTERFACES
// ============================================================================

interface PlayerMetadata {
  name: string;
  fbrefId: string;
  dob?: string;
  height?: string;
  weight?: string;
  foot: 'L' | 'R' | 'B';
  positions: string[];
  imageUrl?: string;
}

// ============================================================================
// MAIN FUNCTIONS
// ============================================================================

/**
 * Get squad list from FBRef team page
 */
async function getSquadList(fbrefTeamId: string): Promise<Array<{ name: string; fbrefId: string }>> {
  const url = `https://fbref.com/en/squads/${fbrefTeamId}/2025-2026/`;

  try {
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      },
      timeout: 30000,
    });

    const html = response.data;
    const $ = cheerio.load(html);

    const players: Array<{ name: string; fbrefId: string }> = [];

    // Find standard stats table for Premier League (id ends with _9)
    $('table[id^="stats_standard_9"] tbody tr').each((_, row) => {
      const $row = $(row);
      const playerLink = $row.find('th[data-stat="player"] a');
      
      if (playerLink.length > 0) {
        const href = playerLink.attr('href');
        const name = playerLink.text().trim();
        const fbrefId = extractFbrefId(href || '');
        
        if (fbrefId) {
          players.push({ name, fbrefId });
        }
      }
    });

    await delay(RATE_LIMITS.fbref);

    return players;
  } catch (error) {
    console.log(`   ⚠️  Failed to fetch squad list: ${error}`);
    await delay(RATE_LIMITS.fbref);
    return [];
  }
}

/**
 * Scrape basic player metadata from player page
 */
async function scrapePlayerMetadata(
  fbrefId: string,
  playerName: string
): Promise<PlayerMetadata | null> {
  const url = `https://fbref.com/en/players/${fbrefId}/`;

  try {
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      },
      timeout: 30000,
    });

    const html = response.data;
    const $ = cheerio.load(html);

    let dob = '';
    let height = '';
    let weight = '';
    let foot: 'L' | 'R' | 'B' = 'R';
    const positions: string[] = [];
    let imageUrl = '';

    // Extract DOB from JSON-LD
    const jsonLd = $('script[type="application/ld+json"]').html();
    if (jsonLd) {
      try {
        const data = JSON.parse(jsonLd);
        dob = data.birthDate || '';
      } catch (e) {
        // Ignore parse errors
      }
    }

    // Extract from paragraphs
    $('p').each((_, p) => {
      const text = $(p).text();

      // Height and weight
      const hwMatch = text.match(/(\d+cm)[^\d]*(\d+kg)/);
      if (hwMatch) {
        height = hwMatch[1];
        weight = hwMatch[2];
      }

      // Foot
      if (text.includes('Footed:')) {
        const footMatch = text.match(/Footed:\s*(\w+)/);
        if (footMatch) {
          const footText = footMatch[1].toLowerCase();
          if (footText.includes('left')) foot = 'L';
          else if (footText.includes('right')) foot = 'R';
          else if (footText.includes('both')) foot = 'B';
        }
      }

      // Positions
      if (text.includes('Position:')) {
        const posText = text.split('Position:')[1].split('▪')[0].trim();
        const posMatches = posText.match(/[A-Z]{2,3}/g);
        if (posMatches) {
          positions.push(...posMatches);
        }
      }
    });

    // Image
    const imgSrc = $('.media-item img').first().attr('src');
    if (imgSrc) {
      imageUrl = imgSrc.startsWith('http') ? imgSrc : `https://fbref.com${imgSrc}`;
    }

    await delay(RATE_LIMITS.fbref);

    return {
      name: playerName,
      fbrefId,
      dob: dob || undefined,
      height: height || undefined,
      weight: weight || undefined,
      foot,
      positions: positions.length > 0 ? positions : ['MF'], // Default to MF if no position found
      imageUrl: imageUrl || undefined,
    };
  } catch (error) {
    console.log(`         ⚠️  Failed to scrape metadata: ${error}`);
    await delay(RATE_LIMITS.fbref);
    return null;
  }
}

/**
 * Create player record
 */
async function createPlayer(
  metadata: PlayerMetadata,
  teamId: string
): Promise<string | null> {
  if (DRY_RUN) {
    console.log('[DRY RUN] Would create player:');
    console.log(`  Name: ${metadata.name}`);
    console.log(`  Positions: ${metadata.positions.join(', ')}`);
    console.log(`  Foot: ${metadata.foot}`);
    return null;
  }

  try {
    // Check if player already exists
    const players: any[] = await client.query(api.players.list);
    const existing = players.find((p: any) => p.name === metadata.name);

    if (existing) {
      logWithTime(`Player already exists: ${existing._id}`);
      return existing._id;
    }

    // Create player
    const playerId = await client.mutation(api.players.create, {
      name: metadata.name,
      dob: metadata.dob,
      height: metadata.height,
      weight: metadata.weight,
      foot: metadata.foot,
      positions: metadata.positions,
      imageUrl: metadata.imageUrl,
      external: [
        { source: 'fbref', externalId: metadata.fbrefId },
      ],
    });

    return playerId;
  } catch (error) {
    console.log(`         ❌ Failed to create player: ${error}`);
    return null;
  }
}

/**
 * Import players for a single team
 */
async function importPlayersForTeam(team: any): Promise<number> {
  // Get FBRef ID
  const fbrefExternal = team.external?.find((e: any) => e.source === 'fbref');

  if (!fbrefExternal) {
    console.log('   ⚠️  No FBRef ID, skipping');
    return 0;
  }

  const fbrefTeamId = fbrefExternal.externalId;

  try {
    // Get squad list
    logWithTime('Fetching squad list...');
    const squadList = await getSquadList(fbrefTeamId);

    if (squadList.length === 0) {
      console.log('   ⚠️  No players found');
      return 0;
    }

    logWithTime(`Found ${squadList.length} players`);

    let created = 0;
    let existing = 0;

    // Process each player
    for (let i = 0; i < squadList.length; i++) {
      const player = squadList[i];
      
      console.log(`      [${i + 1}/${squadList.length}] ${player.name}...`);

      // Scrape metadata
      const metadata = await scrapePlayerMetadata(player.fbrefId, player.name);

      if (!metadata) {
        console.log(`         ⚠️  Skipping (metadata scrape failed)`);
        continue;
      }

      // Create player
      const playerId = await createPlayer(metadata, team._id);

      if (playerId) {
        if (playerId.startsWith('existing')) {
          existing++;
        } else {
          created++;
          logWithTime(`✅ Created: ${metadata.positions.join('/')}`);
        }
      }
    }

    console.log(`   📊 Created: ${created}, Existing: ${existing}`);
    return created;

  } catch (error) {
    console.error(`   ❌ Failed: ${error}`);
    return 0;
  }
}

/**
 * Main import function
 */
async function importPlayers() {
  const startTime = Date.now();
  const results = {
    created: 0,
    existing: 0,
    failed: 0,
    teams: [] as Array<{ name: string; count: number }>,
  };

  console.log('');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  👥 SCRIPT 5: IMPORT PLAYERS');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('');
  console.log(`Season: ${SEASON_NAME}`);
  console.log(`Mode: ${DRY_RUN ? 'DRY RUN' : 'LIVE'}`);
  console.log('');

  try {
    // Get all teams
    logWithTime('Fetching teams...');
    const teams: any[] = await client.query(api.teams.list);

    if (teams.length === 0) {
      throw new Error('No teams found! Run import-2-teams.ts first.');
    }

    logWithTime(`Found ${teams.length} teams`);
    console.log('');

    // Process each team
    let processed = 0;

    for (const team of teams) {
      processed++;

      console.log('');
      console.log(progressBar(processed, teams.length));
      console.log(`\n👥  ${team.name}`);
      console.log('─'.repeat(60));

      try {
        const count = await importPlayersForTeam(team);
        results.created += count;
        results.teams.push({ name: team.name, count });
      } catch (error) {
        console.error(`   ❌ Failed: ${error}`);
        results.failed++;
      }
    }

    // Summary
    const duration = (Date.now() - startTime) / 1000;
    console.log('');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  ✅ IMPORT COMPLETE!');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('');
    console.log('📊 Summary:');
    console.log(`   - Teams processed: ${teams.length}`);
    console.log(`   - Players created: ${results.created}`);
    console.log(`   - Teams failed: ${results.failed}`);
    console.log(`   - Runtime: ${formatDuration(duration)}`);
    console.log('');

    if (!DRY_RUN && results.teams.length > 0) {
      console.log('Players per team:');
      results.teams.forEach((t) => {
        console.log(`   ✅ ${t.name}: ${t.count} players`);
      });
      console.log('');
    }

    // Write log
    const logDir = path.join(process.cwd(), 'logs');
    const logFile = path.join(logDir, 'import-5-players.log');
    fs.writeFileSync(
      logFile,
      JSON.stringify(
        {
          timestamp: new Date().toISOString(),
          results,
          duration,
          status: 'success',
        },
        null,
        2
      )
    );

    logWithTime(`Log written to: ${logFile}`);
    console.log('');

    return results;
  } catch (error) {
    console.error('');
    console.error('❌ ERROR:', error);
    console.error('');

    // Write error log
    const logDir = path.join(process.cwd(), 'logs');
    const logFile = path.join(logDir, 'import-5-players.log');
    fs.writeFileSync(
      logFile,
      JSON.stringify(
        {
          timestamp: new Date().toISOString(),
          error: error instanceof Error ? error.message : String(error),
          duration: (Date.now() - startTime) / 1000,
          status: 'failed',
        },
        null,
        2
      )
    );

    throw error;
  }
}

// ============================================================================
// RUN
// ============================================================================

importPlayers()
  .then((results) => {
    if (results && results.created > 0 && !DRY_RUN) {
      console.log('🎯 Next step: Run import-6-profiles.ts\n');
    }
    process.exit(0);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });

