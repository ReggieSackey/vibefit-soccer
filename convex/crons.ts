import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

/**
 * Automated warehouse refresh after a typical PL matchweek.
 * Tuesday 06:00 UTC — weekend fixtures settled, FBRef pages usually updated.
 */
const crons = cronJobs();

crons.weekly(
  "pl matchweek sync",
  { dayOfWeek: "tuesday", hourUTC: 6, minuteUTC: 0 },
  internal.ingest.matchweekSync.runScheduled
);

export default crons;
