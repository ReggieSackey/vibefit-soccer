/**
 * VALIDATION SCRIPT 4: Validate Tactics Import
 * 
 * Checks:
 * - All teams have tactics
 * - xG values are non-zero
 * - All sliders are between 0 and 1
 * - Competition breakdown exists in _meta
 * - Inference ratios are present
 */

import { ConvexHttpClient } from 'convex/browser';
import { api } from '../convex/_generated/api';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: path.join(process.cwd(), '.env.local') });

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function validate() {
  console.log('');
  console.log('🔍 Validating Tactics Import...');
  console.log('');

  try {
    const teams: any[] = await client.query(api.teams.list);
    console.log(`Found ${teams.length} teams`);
    console.log('');

    const errors: string[] = [];
    const warnings: string[] = [];
    let tacticsChecked = 0;

    for (const team of teams) {
      // Get tactics for this team
      const tactics: any[] = await client.query(api.tactics.getByTeam, {
        teamId: team._id,
      });

      if (tactics.length === 0) {
        errors.push(`${team.name}: No tactics found`);
        console.log(`❌ ${team.name}: No tactics`);
        continue;
      }

      const tactic = tactics[0]; // Get first (current) tactic
      tacticsChecked++;

      console.log(`✅ ${team.name}`);
      console.log(`   Formation: ${tactic.formation}`);

      // Check sliders exist
      if (!tactic.sliders) {
        errors.push(`${team.name}: No sliders object`);
        console.log(`   ❌ No sliders`);
        continue;
      }

      // Check xG
      const xG = tactic.sliders._meta?.composite?.shooting?.xg;
      if (xG === undefined || xG === null) {
        errors.push(`${team.name}: xG is undefined`);
        console.log(`   ❌ xG undefined`);
      } else if (xG === 0) {
        warnings.push(`${team.name}: xG is 0 (might be legitimate)`);
        console.log(`   ⚠️  xG is 0`);
      } else {
        console.log(`   xG: ${xG.toFixed(2)}`);
      }

      // Check SCA
      const sca = tactic.sliders._meta?.composite?.gca?.sca;
      if (sca === undefined || sca === null) {
        warnings.push(`${team.name}: SCA is undefined`);
        console.log(`   ⚠️  SCA undefined`);
      } else if (sca === 0) {
        warnings.push(`${team.name}: SCA is 0`);
        console.log(`   ⚠️  SCA is 0`);
      } else {
        console.log(`   SCA: ${sca.toFixed(0)}`);
      }

      // Check core sliders are 0-1
      const coreSliders = ['press', 'directness', 'width', 'restDefenseRisk'];
      for (const slider of coreSliders) {
        const value = tactic.sliders[slider];
        if (value === undefined || value === null) {
          errors.push(`${team.name}: Slider ${slider} is undefined`);
        } else if (value < 0 || value > 1) {
          errors.push(
            `${team.name}: Slider ${slider} = ${value} (out of range 0-1)`
          );
        }
      }

      // Check _meta structure
      if (!tactic.sliders._meta) {
        errors.push(`${team.name}: Missing _meta`);
        console.log(`   ❌ No _meta`);
      } else {
        // Check competitionBreakdown
        if (!tactic.sliders._meta.competitionBreakdown) {
          warnings.push(`${team.name}: Missing competitionBreakdown`);
        } else {
          const shooting =
            tactic.sliders._meta.competitionBreakdown.shooting || [];
          console.log(`   Competitions scraped: ${shooting.length}`);
        }

        // Check inferenceRatios
        if (!tactic.sliders._meta.inferenceRatios) {
          warnings.push(`${team.name}: Missing inferenceRatios`);
        }

        // Check composite
        if (!tactic.sliders._meta.composite) {
          errors.push(`${team.name}: Missing composite`);
        }
      }

      console.log('');
    }

    // Summary
    console.log('═══════════════════════════════════════════════════════════');
    console.log(`Checked ${tacticsChecked} tactics`);
    console.log('');

    if (errors.length > 0) {
      console.log('❌ VALIDATION FAILED:');
      console.log('');
      console.log('Errors:');
      errors.forEach((err) => console.log(`   - ${err}`));
      console.log('');
    }

    if (warnings.length > 0) {
      console.log('⚠️  WARNINGS:');
      console.log('');
      warnings.forEach((warn) => console.log(`   - ${warn}`));
      console.log('');
    }

    if (errors.length === 0) {
      console.log('✅ ALL VALIDATIONS PASSED');
      if (warnings.length > 0) {
        console.log(`   (${warnings.length} warnings)`);
      }
      console.log('');
      return true;
    }

    return false;
  } catch (error) {
    console.error('');
    console.error('❌ ERROR:', error);
    console.error('');
    return false;
  }
}

validate()
  .then((success) => {
    process.exit(success ? 0 : 1);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });

