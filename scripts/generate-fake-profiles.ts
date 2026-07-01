/**
 * Generate fake profiles for Arsenal and Manchester United
 * For UI development while waiting for FBRef rate limit to expire
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import * as path from 'path';
import { config } from 'dotenv';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

// Realistic stat ranges by position
const POSITION_RANGES = {
  GK: {
    minutes: [1800, 3400],
    goals: [0, 0],
    assists: [0, 1],
    saves: [80, 150],
    cleanSheets: [8, 18],
    saves_pct: [0.65, 0.78],
    psxg_minus_ga: [-5, 8]
  },
  DF: {
    minutes: [1200, 3200],
    goals: [0, 5],
    assists: [0, 6],
    tackles: [40, 90],
    interceptions: [30, 70],
    blocks: [20, 50],
    progressive_passes: [60, 180],
    aerials_won: [30, 80]
  },
  MF: {
    minutes: [1000, 3000],
    goals: [2, 12],
    assists: [3, 15],
    progressive_passes: [80, 200],
    progressive_carries: [40, 120],
    sca: [40, 120],
    gca: [5, 20],
    passes_completed: [800, 2200],
    passes_pct: [75, 92]
  },
  FW: {
    minutes: [1200, 3000],
    goals: [8, 25],
    assists: [4, 15],
    shots: [60, 160],
    shots_on_target: [25, 70],
    xg: [8, 22],
    npxg: [7, 20],
    sca: [50, 130],
    gca: [8, 25],
    successful_dribbles: [20, 80]
  }
};

function randomInRange(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomFloat(min: number, max: number, decimals: number = 2): number {
  const val = Math.random() * (max - min) + min;
  return parseFloat(val.toFixed(decimals));
}

function getPositionCategory(position: string): keyof typeof POSITION_RANGES {
  if (position === 'GK') return 'GK';
  if (['DF', 'LB', 'RB', 'CB', 'LWB', 'RWB'].includes(position)) return 'DF';
  if (['MF', 'CDM', 'CM', 'CAM', 'LM', 'RM'].includes(position)) return 'MF';
  return 'FW';
}

function generateFakeStats(position: string) {
  const posCategory = getPositionCategory(position);
  const ranges = POSITION_RANGES[posCategory];
  
  const minutes = randomInRange(ranges.minutes[0], ranges.minutes[1]);
  const games = Math.ceil(minutes / 90);
  const gamesStarts = Math.floor(games * randomFloat(0.7, 1.0));
  
  // Generate base stats
  const totals: any = {
    minutes,
    games,
    games_starts: gamesStarts,
    goals: randomInRange(ranges.goals[0], ranges.goals[1]),
    assists: randomInRange(ranges.assists[0], ranges.assists[1])
  };
  
  // Position-specific stats
  if (posCategory === 'GK') {
    totals.gk_shots_on_target_against = randomInRange(100, 200);
    totals.gk_saves = randomInRange(ranges.saves![0], ranges.saves![1]);
    totals.gk_clean_sheets = randomInRange(ranges.cleanSheets![0], ranges.cleanSheets![1]);
    totals.gk_psxg_gk_minus_ga = randomFloat(ranges.psxg_minus_ga![0], ranges.psxg_minus_ga![1], 1);
  } else if (posCategory === 'DF') {
    totals.tackles = randomInRange(ranges.tackles![0], ranges.tackles![1]);
    totals.interceptions = randomInRange(ranges.interceptions![0], ranges.interceptions![1]);
    totals.blocks = randomInRange(ranges.blocks![0], ranges.blocks![1]);
    totals.progressive_passes = randomInRange(ranges.progressive_passes![0], ranges.progressive_passes![1]);
    totals.aerials_won = randomInRange(ranges.aerials_won![0], ranges.aerials_won![1]);
    totals.passes_completed = randomInRange(600, 1800);
    totals.passes = Math.floor(totals.passes_completed / randomFloat(0.80, 0.92));
  } else if (posCategory === 'MF') {
    totals.progressive_passes = randomInRange(ranges.progressive_passes![0], ranges.progressive_passes![1]);
    totals.progressive_carries = randomInRange(ranges.progressive_carries![0], ranges.progressive_carries![1]);
    totals.sca = randomInRange(ranges.sca![0], ranges.sca![1]);
    totals.gca = randomInRange(ranges.gca![0], ranges.gca![1]);
    totals.passes_completed = randomInRange(ranges.passes_completed![0], ranges.passes_completed![1]);
    totals.passes = Math.floor(totals.passes_completed / randomFloat(ranges.passes_pct![0]/100, ranges.passes_pct![1]/100));
    totals.tackles = randomInRange(20, 60);
    totals.interceptions = randomInRange(15, 50);
  } else { // FW
    totals.shots = randomInRange(ranges.shots![0], ranges.shots![1]);
    totals.shots_on_target = randomInRange(ranges.shots_on_target![0], ranges.shots_on_target![1]);
    totals.xg = randomFloat(ranges.xg![0], ranges.xg![1], 1);
    totals.npxg = randomFloat(ranges.npxg![0], ranges.npxg![1], 1);
    totals.sca = randomInRange(ranges.sca![0], ranges.sca![1]);
    totals.gca = randomInRange(ranges.gca![0], ranges.gca![1]);
    totals.successful_dribbles = randomInRange(ranges.successful_dribbles![0], ranges.successful_dribbles![1]);
    totals.passes_completed = randomInRange(300, 1000);
    totals.passes = Math.floor(totals.passes_completed / randomFloat(0.70, 0.85));
  }
  
  return totals;
}

function calculatePer90(totals: any): any {
  const per90: any = {};
  const mins90 = totals.minutes / 90;
  
  if (mins90 === 0) return per90;
  
  // Exclude metadata fields
  const EXCLUDE = ['minutes', 'games', 'games_starts', 'age', 'country', 'team', 'league'];
  
  for (const [key, value] of Object.entries(totals)) {
    if (EXCLUDE.includes(key)) continue;
    if (typeof value === 'number') {
      per90[key] = parseFloat((value / mins90).toFixed(2));
    }
  }
  
  return per90;
}

function generateCompetitionBreakdown(totals: any) {
  // Distribute stats across 3 competitions realistically
  const plWeight = randomFloat(0.65, 0.75);
  const clWeight = randomFloat(0.15, 0.25);
  const cupWeight = 1 - plWeight - clWeight;
  
  const breakdown = [
    {
      competition: 'Premier League',
      games: Math.floor(totals.games * plWeight),
      stats: {} as any
    },
    {
      competition: 'Champions Lg',
      games: Math.floor(totals.games * clWeight),
      stats: {} as any
    },
    {
      competition: 'EFL Cup',
      games: Math.floor(totals.games * cupWeight),
      stats: {} as any
    }
  ];
  
  // Distribute stats
  for (const [key, value] of Object.entries(totals)) {
    if (typeof value === 'number' && key !== 'minutes' && key !== 'games') {
      breakdown[0].stats[key] = Math.floor((value as number) * plWeight);
      breakdown[1].stats[key] = Math.floor((value as number) * clWeight);
      breakdown[2].stats[key] = Math.floor((value as number) * cupWeight);
    }
  }
  
  return breakdown;
}

async function generateFakeProfiles() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  🎭 GENERATE FAKE PROFILES');
  console.log('═══════════════════════════════════════════════════════════\n');
  
  // Get season
  const season = await client.query(api.seasons.getByYearComp, {
    year: '2025/2026',
    comp: 'Premier League'
  });
  
  if (!season) {
    console.log('❌ Season not found');
    return;
  }
  
  console.log(`✓ Found season: ${season._id}\n`);
  
  // Get all teams
  const teams = await client.query(api.teams.list, {});
  
  const targetTeams = teams.filter((t: any) => 
    t.name === 'Arsenal' || t.name === 'Manchester Utd'
  );
  
  if (targetTeams.length === 0) {
    console.log('❌ No Arsenal or Manchester United teams found');
    return;
  }
  
  console.log(`Found ${targetTeams.length} target teams:\n`);
  
  const arsenal = targetTeams.find((t: any) => t.name === 'Arsenal');
  const manUtd = targetTeams.find((t: any) => t.name === 'Manchester Utd');
  
  // Smart sampling: Players created alphabetically by club
  // Arsenal = 1st alphabetically (offset 0)
  // Manchester Utd = 14th alphabetically (after 13 teams × ~26 players = offset ~338)
  
  console.log('🔍 Smart sampling players by alphabetical club order...\n');
  
  // Get first 30 players (Arsenal squad)
  const arsenalPlayers = await client.query(api.players.list, {
    limit: 30,
    offset: 0
  });
  
  console.log(`Arsenal region: ${arsenalPlayers.length} players`);
  console.log(`  Sample: ${arsenalPlayers.slice(0, 3).map((p: any) => `${p.name} (${p.position})`).join(', ')}`);
  
  // Get players at offset 338 (13 teams × 26 avg)
  const manUtdPlayers = await client.query(api.players.list, {
    limit: 30,
    offset: 338
  });
  
  console.log(`Man Utd region: ${manUtdPlayers.length} players`);
  console.log(`  Sample: ${manUtdPlayers.slice(0, 3).map((p: any) => `${p.name} (${p.position})`).join(', ')}\n`);
  
  const teamPlayerMap = [
    { team: arsenal, players: arsenalPlayers },
    { team: manUtd, players: manUtdPlayers }
  ];
  
  let totalCreated = 0;
  
  for (const { team, players } of teamPlayerMap) {
    console.log(`\n📊 ${team.name}`);
    console.log('─'.repeat(60));
    console.log(`Assigning ${players.length} players\n`);
    
    let teamCreated = 0;
    
    for (const player of players) {
      try {
        // Check if profile already exists
        const existingProfiles = await client.query(api.profiles.getByPlayer, {
          playerId: player._id
        });
        
        const existing = existingProfiles.find((p: any) => p.seasonId === season._id);
        
        if (existing) {
          console.log(`   ⏭️  ${player.name} - already has profile`);
          continue;
        }
        
        // Generate fake stats
        const totals = generateFakeStats(player.position);
        const per90 = calculatePer90(totals);
        const competitionBreakdown = generateCompetitionBreakdown(totals);
        
        // Create profile with same structure as real profiles
        const profileId = await client.mutation(api.profiles.create, {
          playerId: player._id,
          seasonId: season._id,
          teamId: team._id,
          metrics: {
            totals: {
              minutes: totals.minutes,
              appearances: totals.games,
              goals: totals.goals,
              assists: totals.assists,
              additional: {
                ...totals,
                _meta: {
                  competitionBreakdown,
                  dataQuality: {
                    source: 'fake_data',
                    completeness: 1.0,
                    generatedAt: Date.now()
                  }
                }
              }
            },
            per90: {
              ...per90,
              additional: per90
            }
          }
        });
        
        console.log(`   ✅ ${player.name} (${player.position}) - ${totals.minutes}min | ${totals.goals}g | ${totals.assists}a`);
        teamCreated++;
        totalCreated++;
        
      } catch (error: any) {
        console.log(`   ❌ ${player.name} - Failed: ${error.message}`);
      }
    }
    
    console.log(`\n📊 ${team.name}: Created ${teamCreated} profiles`);
  }
  
  console.log('\n═══════════════════════════════════════════════════════════');
  console.log(`  ✅ COMPLETE! Created ${totalCreated} fake profiles`);
  console.log('═══════════════════════════════════════════════════════════\n');
  console.log('💡 These are realistic fake stats for UI development');
  console.log('   Delete them later and re-run Script 6 for real data\n');
}

generateFakeProfiles()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Error:', error);
    process.exit(1);
  });

