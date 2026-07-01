/**
 * Admin script to clean up profiles for relegated teams in wrong season
 * 
 * USE WITH CAUTION - This deletes data!
 */

import { mutation } from "../_generated/server";
import { v } from "convex/values";

/**
 * Delete all profiles for specific teams in a season
 */
export const deleteTeamProfilesFromSeason = mutation({
  args: {
    teamNames: v.array(v.string()),
    seasonId: v.id("seasons"),
    dryRun: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const dryRun = args.dryRun ?? true;
    
    console.log(`\n🗑️  ${dryRun ? "DRY RUN" : "DELETING"} profiles...`);
    console.log(`Season: ${args.seasonId}`);
    console.log(`Teams: ${args.teamNames.join(", ")}\n`);

    // Get all teams
    const allTeams = await ctx.db.query("teams").collect();
    
    // Find team IDs
    const teamIds = allTeams
      .filter(team => args.teamNames.includes(team.name))
      .map(team => team._id);
    
    console.log(`Found ${teamIds.length} teams to process`);
    
    let totalDeleted = 0;
    
    for (const teamId of teamIds) {
      const team = allTeams.find(t => t._id === teamId);
      console.log(`\n📋 Processing ${team?.name}...`);
      
      // Get all profiles for this team in this season
      const profiles = await ctx.db
        .query("profiles")
        .withIndex("by_team_season", (q) =>
          q.eq("teamId", teamId).eq("seasonId", args.seasonId)
        )
        .collect();
      
      console.log(`   Found ${profiles.length} profiles`);
      
      if (!dryRun) {
        for (const profile of profiles) {
          await ctx.db.delete(profile._id);
          totalDeleted++;
        }
        console.log(`   ✅ Deleted ${profiles.length} profiles`);
      } else {
        console.log(`   ℹ️  Would delete ${profiles.length} profiles`);
        totalDeleted += profiles.length;
      }
    }
    
    console.log(`\n${dryRun ? "📊 DRY RUN COMPLETE" : "✅ DELETION COMPLETE"}`);
    console.log(`Total profiles ${dryRun ? "to delete" : "deleted"}: ${totalDeleted}`);
    
    return {
      dryRun,
      teamsProcessed: teamIds.length,
      profilesAffected: totalDeleted,
    };
  },
});

