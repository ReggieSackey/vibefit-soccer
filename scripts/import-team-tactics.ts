/**
 * Import Team Tactics from FBRef Data
 * 
 * Reads team_styles.json and creates/updates tactics for each team based on:
 * - Formation frequencies (most used formation)
 * - Tactical sliders (press, directness, width, restDefenseRisk)
 * 
 * Run: npx tsx scripts/import-team-tactics.ts
 */

import fs from "fs";
import path from "path";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";

// ============================================================================
// Configuration
// ============================================================================

const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL || process.env.CONVEX_URL;
const TEAM_STYLES_PATH = path.join(process.cwd(), "data/fbref/2025-26/epl/team_styles.json");

if (!CONVEX_URL) {
  console.error("❌ CONVEX_URL not set. Please set NEXT_PUBLIC_CONVEX_URL in .env.local");
  process.exit(1);
}

const client = new ConvexHttpClient(CONVEX_URL);

// ============================================================================
// Team Name Mapping (same as FBRef import)
// ============================================================================

const TEAM_NAME_MAP: Record<string, string> = {
  "Manchester Utd": "Manchester United FC",
  "Manchester United": "Manchester United FC",
  "Man United": "Manchester United FC",
  "Spurs": "Tottenham Hotspur FC",
  "Tottenham": "Tottenham Hotspur FC",
  "Newcastle Utd": "Newcastle United FC",
  "Newcastle": "Newcastle United FC",
  "West Ham": "West Ham United FC",
  "Nott'ham Forest": "Nottingham Forest FC",
  "Nottingham": "Nottingham Forest FC",
  "Wolves": "Wolverhampton Wanderers FC",
  "Brighton": "Brighton & Hove Albion FC",
  "Crystal Palace": "Crystal Palace FC",
  "Bournemouth": "AFC Bournemouth",
  "Ipswich Town": "Ipswich Town FC",
  "Leicester City": "Leicester City FC",
  "Everton": "Everton FC",
  "Fulham": "Fulham FC",
  "Brentford": "Brentford FC",
  "Chelsea": "Chelsea FC",
  "Arsenal": "Arsenal FC",
  "Liverpool": "Liverpool FC",
  "Aston Villa": "Aston Villa FC",
  "Manchester City": "Manchester City FC",
  "Southampton": "Southampton FC",
  // Promoted teams (2025/26)
  "Leeds United": "Leeds United FC",
  "Leeds": "Leeds United FC",
  "Burnley": "Burnley FC",
  "Sunderland": "Sunderland AFC",
};

function normalizeTeamName(fbrefName: string): string {
  return TEAM_NAME_MAP[fbrefName] || fbrefName;
}

// ============================================================================
// Formation Role Templates
// ============================================================================

/**
 * Get roles for a formation
 * Uses the existing role definitions from our default tactics
 */
function getRolesForFormation(formation: string): any[] {
  // Helper to create a role with all required fields
  const role = (id: string, position: string, label: string, x: number, y: number, keyAttrs: string[]) => ({
    id,
    position,
    label,
    defaultX: x,
    defaultY: y,
    keyAttributes: keyAttrs,
  });

  const roleTemplates: Record<string, any[]> = {
    "4-3-3": [
      role("lw", "LW", "Left Winger", 0.2, 0.15, ["pace", "dribbling", "crossing"]),
      role("st", "ST", "Striker", 0.1, 0.5, ["finishing", "positioning", "aerial"]),
      role("rw", "RW", "Right Winger", 0.2, 0.85, ["pace", "dribbling", "crossing"]),
      role("lcm", "CM", "Left Center Mid", 0.4, 0.3, ["passing", "vision", "workrate"]),
      role("cdm", "CDM", "Def. Midfielder", 0.5, 0.5, ["tackling", "positioning", "passing"]),
      role("rcm", "CM", "Right Center Mid", 0.4, 0.7, ["passing", "vision", "workrate"]),
      role("lb", "LB", "Left Back", 0.7, 0.15, ["tackling", "pace", "crossing"]),
      role("lcb", "CB", "Left Center Back", 0.8, 0.35, ["tackling", "heading", "positioning"]),
      role("rcb", "CB", "Right Center Back", 0.8, 0.65, ["tackling", "heading", "positioning"]),
      role("rb", "RB", "Right Back", 0.7, 0.85, ["tackling", "pace", "crossing"]),
    ],
    "4-2-3-1": [
      role("st", "ST", "Striker", 0.1, 0.5, ["finishing", "positioning", "hold-up"]),
      role("lw", "LW", "Left Winger", 0.3, 0.15, ["pace", "dribbling", "crossing"]),
      role("cam", "CAM", "Att. Midfielder", 0.3, 0.5, ["vision", "passing", "creativity"]),
      role("rw", "RW", "Right Winger", 0.3, 0.85, ["pace", "dribbling", "crossing"]),
      role("ldm", "CDM", "Left Def. Mid", 0.5, 0.35, ["tackling", "interceptions", "passing"]),
      role("rdm", "CDM", "Right Def. Mid", 0.5, 0.65, ["tackling", "interceptions", "passing"]),
      role("lb", "LB", "Left Back", 0.7, 0.15, ["tackling", "pace", "crossing"]),
      role("lcb", "CB", "Left Center Back", 0.8, 0.35, ["tackling", "heading", "positioning"]),
      role("rcb", "CB", "Right Center Back", 0.8, 0.65, ["tackling", "heading", "positioning"]),
      role("rb", "RB", "Right Back", 0.7, 0.85, ["tackling", "pace", "crossing"]),
    ],
    "3-4-3": [
      role("lw", "LW", "Left Winger", 0.2, 0.15, ["pace", "dribbling", "finishing"]),
      role("st", "ST", "Striker", 0.1, 0.5, ["finishing", "positioning", "aerial"]),
      role("rw", "RW", "Right Winger", 0.2, 0.85, ["pace", "dribbling", "finishing"]),
      role("lm", "LM", "Left Midfielder", 0.4, 0.1, ["workrate", "crossing", "tackling"]),
      role("lcm", "CM", "Left Center Mid", 0.45, 0.4, ["passing", "vision", "workrate"]),
      role("rcm", "CM", "Right Center Mid", 0.45, 0.6, ["passing", "vision", "workrate"]),
      role("rm", "RM", "Right Midfielder", 0.4, 0.9, ["workrate", "crossing", "tackling"]),
      role("lcb", "CB", "Left Center Back", 0.75, 0.25, ["tackling", "heading", "positioning"]),
      role("cb", "CB", "Center Back", 0.8, 0.5, ["tackling", "heading", "positioning"]),
      role("rcb", "CB", "Right Center Back", 0.75, 0.75, ["tackling", "heading", "positioning"]),
    ],
    "3-5-2": [
      role("ls", "ST", "Left Striker", 0.15, 0.35, ["finishing", "movement", "link-up"]),
      role("rs", "ST", "Right Striker", 0.15, 0.65, ["finishing", "movement", "link-up"]),
      role("lm", "LM", "Left Midfielder", 0.35, 0.1, ["workrate", "crossing", "tackling"]),
      role("lcm", "CM", "Left Center Mid", 0.45, 0.35, ["passing", "vision", "workrate"]),
      role("cm", "CM", "Center Mid", 0.5, 0.5, ["passing", "tackling", "vision"]),
      role("rcm", "CM", "Right Center Mid", 0.45, 0.65, ["passing", "vision", "workrate"]),
      role("rm", "RM", "Right Midfielder", 0.35, 0.9, ["workrate", "crossing", "tackling"]),
      role("lcb", "CB", "Left Center Back", 0.75, 0.25, ["tackling", "heading", "positioning"]),
      role("cb", "CB", "Center Back", 0.8, 0.5, ["tackling", "heading", "positioning"]),
      role("rcb", "CB", "Right Center Back", 0.75, 0.75, ["tackling", "heading", "positioning"]),
    ],
  };

  // Default to 4-3-3 if formation not found
  return roleTemplates[formation] || roleTemplates["4-3-3"];
}

// ============================================================================
// Main Import
// ============================================================================

async function main() {
  console.log("\n🎯 Team Tactics Import\n");
  console.log("=".repeat(60));

  // Load team styles data
  console.log(`📂 Loading data from: ${TEAM_STYLES_PATH}`);
  let teamStyles: any[];
  try {
    teamStyles = JSON.parse(fs.readFileSync(TEAM_STYLES_PATH, "utf8"));
    console.log(`✅ Loaded ${teamStyles.length} teams\n`);
  } catch (error: any) {
    console.error(`❌ Failed to load team styles: ${error.message}`);
    process.exit(1);
  }

  // Get all teams from database
  const teams = await client.query(api.teams.list, {});
  const teamMap = new Map(teams.map((t: any) => [t.name, t]));

  console.log(`📋 Found ${teams.length} teams in database\n`);
  console.log("=".repeat(60));

  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const teamStyle of teamStyles) {
    const normalizedName = normalizeTeamName(teamStyle.team);
    const team = teamMap.get(normalizedName);

    if (!team) {
      console.log(`⏭️  ${teamStyle.team} → Not found in database`);
      skipped++;
      continue;
    }

    // Get most frequent formation
    // The formationFreq is already merged in from formations.json
    const formations = Object.entries(teamStyle.formationFreq || {})
      .sort(([, a]: any, [, b]: any) => b - a);
    
    if (formations.length === 0) {
      console.log(`⚠️  ${team.name} → No formation data found, skipping`);
      skipped++;
      continue;
    }
    
    const primaryFormation = formations[0][0];
    const formationCount = formations[0][1];

    console.log(`\n📊 ${team.name}`);
    console.log(`   Formation: ${primaryFormation} (used ${formationCount}x)`);
    console.log(`   Sliders: Press=${teamStyle.sliders.press.toFixed(2)}, ` +
                `Directness=${teamStyle.sliders.directness.toFixed(2)}, ` +
                `Width=${teamStyle.sliders.width.toFixed(2)}, ` +
                `RestDefRisk=${teamStyle.sliders.restDefenseRisk.toFixed(2)}`);

    // Get roles for this formation
    const roles = getRolesForFormation(primaryFormation);

    // Create manager ID from team name (simple approach)
    const managerId = team.managerId || `${team.name.replace(/\s+/g, "_")}_manager`;

    // Create or update tactic
    try {
      const tacticName = `${team.name} - ${primaryFormation} (2025/26)`;
      
      // Check if tactic already exists for this manager
      const existingTactics = await client.query(api.tactics.getByManager, { 
        managerId 
      });

      let tacticId;

      if (existingTactics && existingTactics.length > 0) {
        // Update existing tactic
        tacticId = existingTactics[0]._id;
        await client.mutation(api.tactics.update, {
          id: tacticId,
          name: tacticName,
          formation: primaryFormation,
          inPossessionShape: primaryFormation,
          outOfPossessionShape: primaryFormation, // Simplified
          roles,
          sliders: teamStyle.sliders,
          notes: `Auto-generated from FBRef data (${formationCount} matches). ` +
                 `Metrics: ${Object.keys(teamStyle.metrics || {}).length} stats analyzed.`,
        });
        console.log(`   ✅ Updated existing tactic`);
        updated++;
      } else {
        // Create new tactic
        tacticId = await client.mutation(api.tactics.create, {
          name: tacticName,
          formation: primaryFormation,
          inPossessionShape: primaryFormation,
          outOfPossessionShape: primaryFormation,
          managerId,
          roles,
          sliders: teamStyle.sliders,
          notes: `Auto-generated from FBRef data (${formationCount} matches). ` +
                 `Metrics: ${Object.keys(teamStyle.metrics || {}).length} stats analyzed.`,
        });
        console.log(`   ✅ Created new tactic`);
        created++;
      }

      // Link team to tactic
      await client.mutation(api.teams.update, {
        id: team._id,
        tacticId,
        managerId,
      });
      console.log(`   ✅ Linked team to tactic`);

    } catch (error: any) {
      console.error(`   ❌ Error: ${error.message}`);
      skipped++;
    }
  }

  console.log("\n" + "=".repeat(60));
  console.log("✅ IMPORT COMPLETE");
  console.log("=".repeat(60));
  console.log(`Created: ${created}`);
  console.log(`Updated: ${updated}`);
  console.log(`Skipped: ${skipped}\n`);
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});

