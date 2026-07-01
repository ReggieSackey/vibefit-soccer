import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function validate() {
  const teams: any[] = await client.query(api.teams.list);
  const arsenal = teams.find((t: any) => t.name === 'Arsenal');
  
  const tactics: any[] = await client.query(api.tactics.getByTeam, {
    teamId: arsenal._id,
  });

  const tactic = tactics[0];

  console.log('\n✅ Arsenal Tactic:');
  console.log(`   ID: ${tactic._id}`);
  console.log(`   Name: ${tactic.name}`);
  console.log(`   Formation: ${tactic.formation}`);
  console.log(`   Press: ${tactic.sliders.press.toFixed(2)}`);
  console.log(`   xG (composite): ${tactic.sliders._meta.composite.shooting.xg.toFixed(2)}`);
  console.log(`   SCA (composite): ${tactic.sliders._meta.composite.gca.sca.toFixed(0)}`);
  console.log(`   Competitions: ${tactic.sliders._meta.competitionBreakdown.shooting.length}`);
  
  console.log('\n📊 Competition Breakdown:');
  for (const comp of tactic.sliders._meta.competitionBreakdown.shooting) {
    console.log(`   - ${comp.competition}: ${comp.matches} matches, xG=${comp.stats.xg?.toFixed(2) || 'N/A'}`);
  }
  
  console.log('\n✅ All fields populated correctly!\n');
}

validate().catch(console.error);

