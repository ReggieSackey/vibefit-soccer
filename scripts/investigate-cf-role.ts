/**
 * Investigate CF role issue - check what role ID is used and if it's found
 */

import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function investigateCFRole() {
  try {
    // Find Man Utd
    const teams = await client.query(api.teams.list, {});
    const manUtd = teams.find((t: any) => 
      t.name?.toLowerCase().includes('manchester') || 
      t.name?.toLowerCase().includes('man utd')
    );

    if (!manUtd) {
      console.log("❌ Man Utd not found");
      return;
    }

    console.log(`✅ Found: ${manUtd.name} (${manUtd._id})\n`);

    // Get their tactic
    if (!manUtd.tacticId) {
      console.log("❌ Man Utd has no tactic");
      return;
    }

    const tactic = await client.query(api.tactics.get, { id: manUtd.tacticId });
    if (!tactic) {
      console.log("❌ Tactic not found");
      return;
    }

    console.log(`📋 Tactic: ${tactic.name}`);
    console.log(`📋 Formation: ${tactic.formation}\n`);

    // Check all roles
    console.log("📋 Roles in tactic:");
    for (const role of tactic.roles) {
      console.log(`   - ID: "${role.id}", Position: "${role.position}", Label: "${role.label}"`);
    }

    // Find CF/ST/FW roles
    const forwardRoles = tactic.roles.filter((r: any) => 
      r.id.toLowerCase().includes('cf') || 
      r.id.toLowerCase().includes('st') || 
      r.id.toLowerCase().includes('fw') ||
      r.position === 'CF' || 
      r.position === 'ST' || 
      r.position === 'FW'
    );

    console.log(`\n🎯 Forward roles found: ${forwardRoles.length}`);
    for (const role of forwardRoles) {
      console.log(`   - ID: "${role.id}", Position: "${role.position}", Label: "${role.label}"`);
      
      // Check if getRoleWeights can find it
      const { getRoleWeights } = await import('../convex/fitness/roleWeightsPer90');
      const weights = getRoleWeights(role.id, tactic.formation);
      
      if (weights) {
        console.log(`     ✅ Weights found: ${weights.label} (${weights.position})`);
        console.log(`     ✅ Has baseW: ${Object.keys(weights.baseW).length} stats`);
      } else {
        console.log(`     ❌ NO WEIGHTS FOUND for role ID "${role.id}"`);
      }
    }

    // Test getFormationRoleWeights
    console.log(`\n🧮 Testing getFormationRoleWeights...`);
    const { getFormationRoleWeights } = await import('../convex/fitness/roleWeightsPer90');
    const roleWeightsMap = getFormationRoleWeights(
      tactic.roles.map((r: any) => ({
        id: r.id,
        position: r.position,
        label: r.label,
      })),
      tactic.formation
    );

    console.log(`   Role weights map size: ${roleWeightsMap.size}`);
    console.log(`   Expected roles: ${tactic.roles.length}`);
    
    if (roleWeightsMap.size < tactic.roles.length) {
      console.log(`   ⚠️  WARNING: Some roles were not found!`);
      const foundIds = Array.from(roleWeightsMap.keys());
      const allIds = tactic.roles.map((r: any) => r.id);
      const missing = allIds.filter(id => !foundIds.includes(id));
      console.log(`   Missing role IDs: ${missing.join(', ')}`);
    }

    // Check if CF role is in the map
    for (const role of forwardRoles) {
      const found = roleWeightsMap.get(role.id);
      if (found) {
        console.log(`   ✅ "${role.id}" found in map`);
      } else {
        console.log(`   ❌ "${role.id}" NOT in map - THIS IS THE PROBLEM!`);
      }
    }

  } catch (error: any) {
    console.error("❌ Error:", error.message);
    console.error(error.stack);
  }
}

investigateCFRole();



