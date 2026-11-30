/**
 * One-off repair: restore provenance on playerSeasonStats rows.
 *
 * The first markstats load labeled merged rows "migration+markstats", but an
 * early idempotent re-run overwrote the label with plain "markstats" (fixed
 * in applyRows since). markstats never writes FBref-vocabulary keys like
 * assists_per90, so any "markstats" row carrying them was demonstrably merged.
 *
 *   npx convex run ingest/repairProvenance:run
 */

import { mutation } from "../_generated/server";
import { v } from "convex/values";

/** Keys only the FBref/migration path ever wrote. */
const FBREF_ONLY_KEYS = ["assists_per90", "crosses_per90", "blocks_per90"];

export const run = mutation({
  args: { dryRun: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const dryRun = args.dryRun ?? false;
    const rows = await ctx.db.query("playerSeasonStats").collect();
    let repaired = 0;
    for (const r of rows) {
      if (r.source !== "markstats") continue;
      const merged = FBREF_ONLY_KEYS.some((k) => r.per90[k] !== undefined);
      if (!merged) continue;
      if (!dryRun) {
        await ctx.db.patch(r._id, { source: "migration+markstats" });
      }
      repaired++;
    }
    return { dryRun, repaired };
  },
});
