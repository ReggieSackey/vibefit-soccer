/**
 * Inspect Manchester United tactic to see what roles are actually defined
 */

import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";

const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

async function inspectManUtdTactic() {
  console.log("🔍 Inspecting Manchester United tactic...\n");

  try {
    // Find Manchester United
    const teams = await client.query(api.teams.list, {});
    const manUtd = teams.find((t: any) => 
      t.name?.toLowerCase().includes('manchester united') ||
      t.name?.toLowerCase().includes('man utd') ||
      t.shortName?.toLowerCase().includes('man utd')
    );

    if (!manUtd) {
      console.log("❌ Manchester United not found");
      console.log("Available teams:", teams.map((t: any) => t.name).slice(0, 10));
      return;
    }

    console.log(`✅ Found: ${manUtd.name} (${manUtd._id})`);
    console.log(`   Tactic ID: ${manUtd.tacticId || 'None'}\n`);

    if (!manUtd.tacticId) {
      console.log("❌ No tactic assigned to Manchester United");
      return;
    }

    // Get the tactic
    const tactic = await client.query(api.tactics.get, { id: manUtd.tacticId });

    if (!tactic) {
      console.log("❌ Tactic not found");
      return;
    }

    console.log(`📋 Tactic: ${tactic.name}`);
    console.log(`   Formation: ${tactic.formation}`);
    console.log(`   Roles: ${tactic.roles.length}\n`);

    console.log("🎯 Role Definitions:\n");
    for (const role of tactic.roles) {
      console.log(`   ID: "${role.id}"`);
      console.log(`   Label: ${role.label}`);
      console.log(`   Position: ${role.position}`);
      console.log(`   Key Attributes: ${role.keyAttributes?.join(', ') || 'None'}`);
      console.log(`   Default Position: (${role.defaultX.toFixed(2)}, ${role.defaultY.toFixed(2)})`);
      console.log("");
    }

    // Find center forward role
    const cfRole = tactic.roles.find((r: any) => 
      r.id.toLowerCase().includes('cf') ||
      r.id.toLowerCase().includes('st') ||
      r.position === 'CF' ||
      r.position === 'ST' ||
      r.label.toLowerCase().includes('forward') ||
      r.label.toLowerCase().includes('striker')
    );

    if (cfRole) {
      console.log("🎯 CENTER FORWARD ROLE FOUND:");
      console.log(`   Role ID: "${cfRole.id}"`);
      console.log(`   Label: ${cfRole.label}`);
      console.log(`   Position: ${cfRole.position}`);
    } else {
      console.log("⚠️  No center forward role found matching common patterns");
    }

    // Test getFormationRoleWeights
    console.log("\n🔧 Testing getFormationRoleWeights...");
    const { getFormationRoleWeights } = await import('../convex/fitness/roleWeightsPer90');
    const roleWeightsMap = getFormationRoleWeights(
      tactic.roles.map((r: any) => ({
        id: r.id,
        position: r.position,
        label: r.label,
      })),
      tactic.formation
    );

    console.log(`   Found ${roleWeightsMap.size} role weights\n`);
    
    for (const [roleId, weights] of roleWeightsMap.entries()) {
      console.log(`   "${roleId}": ${weights.label} (${Object.keys(weights.baseW).length} stats)`);
    }

    // Check which roles are missing
    const missingRoles = tactic.roles.filter((r: any) => !roleWeightsMap.has(r.id));
    if (missingRoles.length > 0) {
      console.log("\n⚠️  ROLES WITHOUT WEIGHTS:");
      for (const role of missingRoles) {
        console.log(`   "${role.id}" (${role.label}, ${role.position})`);
      }
    }

  } catch (error: any) {
    console.error("❌ Error:", error.message);
    console.error(error.stack);
  }
}

inspectManUtdTactic();
