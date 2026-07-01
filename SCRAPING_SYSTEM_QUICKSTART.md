# AUTOMATED SCRAPING SYSTEM - QUICK START GUIDE

**For LLMs implementing this system**

---

## 📚 DOCUMENT STRUCTURE

This system is documented across 3 files:

1. **AUTOMATED_SCRAPING_SYSTEM.md** - Architecture, schema, context
2. **AUTOMATED_SCRAPING_SYSTEM_PART2.md** - Core components, code examples
3. **AUTOMATED_SCRAPING_SYSTEM_PART3.md** - Testing, deployment, operations

**Read all 3 before starting implementation!**

---

## 🎯 WHAT YOU'RE BUILDING

A production-grade automated system that:
- Updates player/team data weekly after matchdays
- Handles rate limits intelligently with exponential backoff
- Preserves historical data for trajectory analysis
- Scales across multiple leagues
- Runs economically on Convex serverless

---

## 🏗️ ARCHITECTURE AT A GLANCE

```
Cron (Monday 2am)
    ↓
Detect which teams played
    ↓
Create Job
    ↓
Populate Queue (spaced 10s apart)
    ↓
Process Queue (every 30s)
    ↓
Scrape → Store → Analytics
```

---

## 💾 NEW TABLES TO CREATE

Add to `convex/schema.ts`:

1. **scraping_jobs** - High-level update cycles
2. **scraping_queue** - Granular tasks
3. **rate_limit_state** - Track rate limiting per source
4. **scraping_alerts** - Notifications for issues
5. **historical_seasons** - Past season data (backfill)
6. **career_stats** - Computed analytics
7. **player_milestones** - Auto-detected events

**Modify existing:**
- **profiles** - Add `matchday`, `capturedAt`, `ageAtCapture`

---

## 📂 NEW FILES TO CREATE

### Scraping Layer
```
convex/scraping/
  ├── scheduler.ts      - Detect matchdays, create jobs
  ├── queue.ts          - Populate and manage task queue
  ├── processor.ts      - Execute tasks from queue
  ├── rateLimit.ts      - Track and enforce rate limits
  ├── jobs.ts          - Job CRUD operations
  └── alerts.ts        - Alert management
```

### Analytics Layer
```
convex/analytics/
  ├── careerStats.ts   - Compute career trajectories
  ├── formDetection.ts - Detect hot/cold streaks
  └── comparables.ts   - Find similar players
```

### Monitoring
```
convex/monitoring/
  └── dashboard.ts     - Admin dashboard queries
```

### Notifications
```
convex/notifications/
  └── alerts.ts        - Send emails/Slack/SMS
```

### Cron Configuration
```
convex/crons.ts       - Define all cron jobs
```

---

## 🔧 IMPLEMENTATION PHASES

### Phase 1: Database (Week 1)
1. Add all 7 new tables to schema
2. Modify profiles table
3. Push to Convex
4. Verify in dashboard

### Phase 2: Core Components (Week 1-2)
1. Rate limit manager (`rateLimit.ts`)
2. Job manager (`jobs.ts`)
3. Queue manager (`queue.ts`)
4. Scheduler (`scheduler.ts`)
5. Processor (`processor.ts`)

**Test each in isolation!**

### Phase 3: Analytics (Week 2-3)
1. Career stats calculator
2. Form detection
3. Comparable players finder
4. Integrate with UI

### Phase 4: Monitoring (Week 3)
1. Dashboard queries
2. Alert system
3. Notification integrations (email, Slack)
4. Admin UI

### Phase 5: Historical Backfill (Week 4)
1. Create backfill script
2. Test on 1 team
3. Run for all teams
4. Verify data quality

---

## 🎨 KEY DESIGN PATTERNS

### 1. Queue-Based Processing
**WHY**: Avoids paying for wait time, handles rate limits gracefully

```typescript
// BAD: Pay for sleep time
for (const player of players) {
  await scrape(player);
  await sleep(10000); // ❌ Billing!
}

// GOOD: Schedule next batch
async function processBatch() {
  for (let i = 0; i < 10; i++) {
    await scrape(players[i]);
  }
  // Schedule next batch in 2 minutes
  await scheduler.runAfter(120000, api.processor.processBatch);
}
```

### 2. Exponential Backoff
**WHY**: Prevents hammering FBRef when rate limited

```typescript
const BACKOFF_SCHEDULE = [
  30 * 60 * 1000,   // 30 min
  60 * 60 * 1000,   // 1 hour
  2 * 60 * 60 * 1000,  // 2 hours
  4 * 60 * 60 * 1000,  // 4 hours
  12 * 60 * 60 * 1000, // 12 hours
  24 * 60 * 60 * 1000, // 24 hours
];
```

### 3. Historical Preservation
**WHY**: Enables time-series analysis, trajectory detection

```typescript
// NEVER update existing profiles
// ALWAYS create new snapshots

if (existingProfile && sameMatchday) {
  await update(existingProfile); // Update within same matchday
} else {
  await create(newProfile); // New matchday = new record
}
```

### 4. Incremental Updates
**WHY**: 10x efficiency, fewer requests, faster updates

```typescript
// Only update teams that played this week
const teamsToUpdate = await detectTeamsThatPlayed();
// Not all 20 teams, maybe just 10 that had matches
```

---

## 🧪 TESTING CHECKLIST

Before deploying:

- [ ] Unit tests for rate limit manager
- [ ] Unit tests for queue operations
- [ ] Integration test: full job cycle
- [ ] Test rate limit detection and backoff
- [ ] Test task retry logic
- [ ] Test alert notifications
- [ ] Performance test: 1000 tasks
- [ ] End-to-end test with mocked scraping

---

## 🚨 CRITICAL GOTCHAS

### 1. Rate Limit State is Global
One 429 error = ALL tasks paused. Design for this!

### 2. Convex Action Timeouts
Actions timeout after 60 min max. Use recursive scheduling for long jobs.

### 3. Time Zones
All timestamps in UTC. Matchdays vary by league.

### 4. Team Name Matching
Use `normalizeTeamName()` from `import-utils.ts` everywhere!

### 5. FBRef Structure Changes
FBRef can change HTML structure. Always validate scraped data.

### 6. Historical Data Quality
Older seasons may have incomplete data. Mark with `dataQuality` field.

---

## 🎯 VALIDATION POINTS

After each phase, verify:

### Phase 1
- All tables exist in Convex dashboard
- Indexes created correctly
- Can insert test records

### Phase 2
- Rate limit manager blocks after N requests
- Queue returns tasks in correct order
- Processor executes tasks successfully
- Scheduler creates jobs on schedule

### Phase 3
- Career stats computed correctly
- Trajectory matches visual inspection
- Form detection makes sense

### Phase 4
- Dashboard shows real-time data
- Alerts sent to correct channels
- Admin actions work

### Phase 5
- Historical data scraped accurately
- Profiles link to correct players
- No duplicate records

---

## 📊 SUCCESS METRICS

**Week 1:** Can update 1 team successfully  
**Week 2:** Full EPL update runs without errors  
**Week 3:** Analytics visible in UI  
**Week 4:** Multi-league support working  

**Production:**
- 99% job success rate
- <1% data inconsistencies
- Within Convex free tier (initially)
- No manual intervention needed weekly

---

## 🔗 DEPENDENCIES

**Existing Code to Reuse:**
- `scripts/import-utils.ts` - Team name matching, delays
- `scripts/import-4-tactics.ts` - Tactical scraping logic
- `scripts/import-6-profiles-complete.ts` - Player scraping logic
- `convex/schema.ts` - Existing table definitions

**New Dependencies:**
```json
{
  "resend": "^3.0.0",        // Email alerts
  "@slack/webhook": "^7.0.0" // Slack alerts
}
```

---

## 🎓 LEARNING RESOURCES

**Convex Specifics:**
- Cron jobs: https://docs.convex.dev/scheduling/cron-jobs
- Actions vs Mutations: https://docs.convex.dev/functions
- Scheduled functions: https://docs.convex.dev/scheduling/scheduled-functions

**Web Scraping:**
- Cheerio docs: https://cheerio.js.org/
- Axios timeout: https://axios-http.com/docs/cancellation

**Rate Limiting:**
- RFC 6585 (HTTP 429): https://datatracker.ietf.org/doc/html/rfc6585
- Exponential backoff: https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/

---

## 💬 IMPLEMENTATION TIPS

1. **Start small** - Test with 1 team before scaling
2. **Mock scraping first** - Test queue/job logic without hitting FBRef
3. **Use dry-run modes** - Add `DRY_RUN` flags everywhere
4. **Log verbosely** - You'll need it for debugging
5. **Monitor closely** - Watch first few runs like a hawk
6. **Have rollback plan** - Can revert schema changes if needed

---

## 🆘 TROUBLESHOOTING

**Jobs not starting?**
- Check cron configuration in Convex dashboard
- Verify cron timezone (UTC)

**Tasks not processing?**
- Check rate limit state (`blockedUntil`)
- Verify queue processor cron is running
- Check for task errors in logs

**Rate limited immediately?**
- FBRef may have blocked your IP
- Wait 2-3 hours and try again
- Consider IP rotation (advanced)

**Analytics not computing?**
- Verify sufficient historical data exists
- Check for null/undefined values
- Validate computation logic with known good data

---

## 🎉 YOU GOT THIS!

This is a complex system, but it's well-architected and thoroughly documented. Take it one phase at a time, test extensively, and don't skip the validation steps.

**The end result will be spectacular:** A self-updating football intelligence platform that provides insights no one else has.

Now go build it! ⚽🚀

---

**Questions while implementing?**
- Re-read the 3-part documentation
- Check existing code in `scripts/` and `convex/`
- Validate assumptions with test data
- When in doubt, start with a simpler version and iterate

**Good luck!**

