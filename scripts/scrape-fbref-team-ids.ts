/**
 * Scrape FBRef Team IDs from Premier League Page
 * 
 * Fetches all team IDs from the Premier League standings/stats page.
 * 
 * Usage: npx tsx scripts/scrape-fbref-team-ids.ts
 */

import * as cheerio from 'cheerio';
import { normalizeFBRefTeam } from '../convex/imports/teamNameMap';

const PREMIER_LEAGUE_URL = 'https://fbref.com/en/comps/9/Premier-League-Stats';

interface TeamInfo {
  name: string;
  fbrefId: string;
  fbrefName: string;
  canonicalName: string;
  url: string;
}

async function scrapeTeamIDs(): Promise<TeamInfo[]> {
  console.log('🔍 Scraping FBRef Premier League page...');
  console.log(`   URL: ${PREMIER_LEAGUE_URL}\n`);
  
  // Fetch the page
  const response = await fetch(PREMIER_LEAGUE_URL);
  
  if (!response.ok) {
    throw new Error(`Failed to fetch: ${response.status} ${response.statusText}`);
  }
  
  const html = await response.text();
  const $ = cheerio.load(html);
  
  const teams: TeamInfo[] = [];
  
  // Find the standings table
  // FBRef has a table with class "stats_table" and id that contains "overall"
  const standingsTable = $('table.stats_table').first();
  
  // Extract team links from the table
  standingsTable.find('tbody tr').each((_, row) => {
    const teamCell = $(row).find('td[data-stat="team"]');
    const teamLink = teamCell.find('a');
    
    if (teamLink.length > 0) {
      const href = teamLink.attr('href');
      const fbrefName = teamLink.text().trim();
      
      if (href) {
        // Extract team ID from URL
        // Format: /en/squads/19538871/2025-2026/Manchester-United-Stats
        const match = href.match(/\/en\/squads\/([a-f0-9]+)\//);
        
        if (match) {
          const fbrefId = match[1];
          const canonicalName = normalizeFBRefTeam(fbrefName);
          const fullUrl = `https://fbref.com${href}`;
          
          teams.push({
            name: fbrefName,
            fbrefId,
            fbrefName,
            canonicalName,
            url: fullUrl
          });
        }
      }
    }
  });
  
  return teams;
}

async function main() {
  try {
    const teams = await scrapeTeamIDs();
    
    console.log(`✅ Found ${teams.length} teams\n`);
    console.log('='.repeat(70));
    
    // Display results
    teams.forEach((team, i) => {
      console.log(`${i + 1}. ${team.canonicalName}`);
      console.log(`   FBRef ID: ${team.fbrefId}`);
      console.log(`   FBRef Name: ${team.fbrefName}`);
      console.log(`   URL: ${team.url}\n`);
    });
    
    console.log('='.repeat(70));
    
    // Generate TypeScript mapping code
    console.log('\n📋 TypeScript mapping for fbrefTeamMap.ts:\n');
    console.log('export const FBREF_TEAM_IDS: Record<string, string> = {');
    teams.forEach(team => {
      console.log(`  "${team.canonicalName}": "${team.fbrefId}",`);
    });
    console.log('};\n');
    
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

main();

