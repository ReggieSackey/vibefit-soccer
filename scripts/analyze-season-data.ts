import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";

const CONVEX_URL = process.env.CONVEX_URL || "https://ideal-chameleon-943.convex.cloud";
const client = new ConvexHttpClient(CONVEX_URL);

async function main() {
  const seasonId2425 = "jh75z9cfddhndgksg26ssngf357scr09" as any;
  const seasonId2526 = "jh76d8z1p7wqpyyhkjav7g7vvd7sf7c1" as any;

  console.log("\n📊 SEASON DATA ANALYSIS\n");
  console.log("=".repeat(60));

  // Get all teams
  const allTeams = await client.query(api.teams.list, {});
  console.log(`\n📋 Total teams in database: ${allTeams.length}`);

  // Get profiles for each season
  const profiles2425 = await client.query(api.profiles.listBySeason, { seasonId: seasonId2425 });
  const profiles2526 = await client.query(api.profiles.listBySeason, { seasonId: seasonId2526 });

  console.log(`\n📈 2024/25 Season:`);
  console.log(`   - ${profiles2425.length} player profiles`);
  
  // Count unique teams for 2024/25
  const teams2425 = new Set(profiles2425.map((p: any) => p.teamId).filter(Boolean));
  console.log(`   - ${teams2425.size} teams with players`);
  
  // List teams
  const teamNames2425 = await Promise.all(
    Array.from(teams2425).map(async (teamId: any) => {
      const team = allTeams.find((t: any) => t._id === teamId);
      return team?.name || "Unknown";
    })
  );
  console.log(`   - Teams: ${teamNames2425.sort().join(", ")}`);

  console.log(`\n📈 2025/26 Season:`);
  console.log(`   - ${profiles2526.length} player profiles`);
  
  // Count unique teams for 2025/26
  const teams2526 = new Set(profiles2526.map((p: any) => p.teamId).filter(Boolean));
  console.log(`   - ${teams2526.size} teams with players`);
  
  // List teams
  const teamNames2526 = await Promise.all(
    Array.from(teams2526).map(async (teamId: any) => {
      const team = allTeams.find((t: any) => t._id === teamId);
      return team?.name || "Unknown";
    })
  );
  console.log(`   - Teams: ${teamNames2526.sort().join(", ")}`);

  // Check for relegated teams in 2025/26
  const relegatedTeams = ["Leicester City FC", "Southampton FC", "Ipswich Town FC"];
  const promotedTeams = ["Burnley FC", "Leeds United FC", "Sunderland AFC"];
  
  console.log(`\n⚠️  Relegated teams (should NOT be in 2025/26):`);
  relegatedTeams.forEach(name => {
    const inSeason = teamNames2526.includes(name);
    console.log(`   - ${name}: ${inSeason ? "❌ FOUND (BAD)" : "✅ Not found (GOOD)"}`);
  });

  console.log(`\n✅ Promoted teams (should be in 2025/26):`);
  promotedTeams.forEach(name => {
    const inSeason = teamNames2526.includes(name);
    console.log(`   - ${name}: ${inSeason ? "✅ FOUND (GOOD)" : "❌ Not found (BAD)"}`);
  });

  console.log("\n" + "=".repeat(60));
}

main().catch(console.error);

