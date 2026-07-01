# AUTOMATED SCRAPING SYSTEM - PART 3: Testing, Deployment & Operations

This document continues from AUTOMATED_SCRAPING_SYSTEM_PART2.md

---

## 🧪 TESTING STRATEGY

### Unit Tests

```typescript
// test/scraping/rateLimit.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { ConvexTest } from 'convex-test';
import { api } from '../convex/_generated/api';

describe('Rate Limit Manager', () => {
  let t: ConvexTest;
  
  beforeEach(async () => {
    t = new ConvexTest();
  });
  
  it('should allow requests within window limit', async () => {
    const canMake1 = await t.query(api.scraping.rateLimit.canMakeRequest, {
      source: 'fbref'
    });
    expect(canMake1).toBe(true);
    
    // Record 5 requests (limit is 6)
    for (let i = 0; i < 5; i++) {
      await t.mutation(api.scraping.rateLimit.recordRequest, {
        source: 'fbref',
        success: true
      });
    }
    
    const canMake2 = await t.query(api.scraping.rateLimit.canMakeRequest, {
      source: 'fbref'
    });
    expect(canMake2).toBe(true);
  });
  
  it('should block after hitting window limit', async () => {
    // Record 6 requests (hit limit)
    for (let i = 0; i < 6; i++) {
      await t.mutation(api.scraping.rateLimit.recordRequest, {
        source: 'fbref',
        success: true
      });
    }
    
    const canMake = await t.query(api.scraping.rateLimit.canMakeRequest, {
      source: 'fbref'
    });
    expect(canMake).toBe(false);
  });
  
  it('should implement exponential backoff on rate limit hits', async () => {
    // First rate limit
    const duration1 = await t.mutation(api.scraping.rateLimit.recordRateLimit, {
      source: 'fbref'
    });
    expect(duration1).toBe(30 * 60 * 1000); // 30 minutes
    
    // Second rate limit
    const duration2 = await t.mutation(api.scraping.rateLimit.recordRateLimit, {
      source: 'fbref'
    });
    expect(duration2).toBe(60 * 60 * 1000); // 1 hour
  });
  
  it('should reset window after window duration', async () => {
    // TODO: Implement with time mocking
  });
});
```

---

### Integration Tests

```typescript
// test/scraping/queueProcessor.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { ConvexTest } from 'convex-test';
import { api, internal } from '../convex/_generated/api';

describe('Queue Processor', () => {
  let t: ConvexTest;
  
  beforeEach(async () => {
    t = new ConvexTest();
    
    // Seed test data
    const seasonId = await t.mutation(api.seasons.create, {
      year: "2025/2026",
      comp: "Premier League",
      start: "2025-08-15",
      end: "2026-05-20"
    });
    
    const teamId = await t.mutation(api.teams.create, {
      name: "Test FC",
      fbrefId: "test123",
      imageUrl: null,
      seasonId,
      leagueId: "test"
    });
    
    const playerId = await t.mutation(api.players.create, {
      name: "Test Player",
      fbrefId: "player123",
      teamId,
      position: "MF",
      nationality: "England",
      birthYear: 2000,
      imageUrl: null,
      foot: null
    });
  });
  
  it('should create tasks when job is started', async () => {
    const jobId = await t.mutation(internal.scraping.jobs.create, {
      league: "Premier League",
      leagueCode: "EPL",
      season: "2025/2026",
      type: "incremental",
      priority: 1,
      scheduledFor: Date.now(),
      teamsToUpdate: [],
      progress: {
        teamsProcessed: 0,
        teamsTotal: 1,
        playersProcessed: 0,
        playersTotal: 0,
        currentPhase: "pending",
        errors: []
      },
      retryCount: 0
    });
    
    await t.mutation(internal.scraping.queue.populateQueueForJob, {
      jobId
    });
    
    const tasks = await t.query(internal.scraping.queue.getNextTasks, {
      limit: 10
    });
    
    expect(tasks.length).toBeGreaterThan(0);
    expect(tasks[0].jobId).toBe(jobId);
  });
  
  it('should handle task failures with retry logic', async () => {
    // TODO: Implement with mocked scraper
  });
  
  it('should reschedule all tasks when rate limited', async () => {
    // TODO: Implement
  });
});
```

---

### End-to-End Tests

```typescript
// test/scraping/fullCycle.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { ConvexTest } from 'convex-test';
import { api, internal } from '../convex/_generated/api';

describe('Full Scraping Cycle', () => {
  let t: ConvexTest;
  
  beforeEach(async () => {
    t = new ConvexTest();
    // Seed complete database state
  });
  
  it('should complete full update cycle', async () => {
    // 1. Trigger job creation
    await t.action(internal.scraping.scheduler.detectAndScheduleJobs, {});
    
    // 2. Verify job created
    const jobs = await t.query(api.scraping.jobs.getActiveJobs, {});
    expect(jobs.length).toBeGreaterThan(0);
    
    // 3. Process queue (with mocked scraping)
    // TODO: Mock axios requests
    
    // 4. Verify profiles created
    const profiles = await t.query(api.profiles.list, {});
    expect(profiles.length).toBeGreaterThan(0);
    
    // 5. Verify career stats computed
    const careerStats = await t.query(api.analytics.careerStats.get, {
      playerId: profiles[0].playerId
    });
    expect(careerStats).toBeDefined();
    expect(careerStats.currentTrajectory).toBeDefined();
  });
});
```

---

### Performance Tests

```typescript
// test/performance/queueThroughput.test.ts
import { describe, it, expect } from 'vitest';
import { ConvexTest } from 'convex-test';

describe('Queue Performance', () => {
  it('should handle 1000 tasks without degradation', async () => {
    const t = new ConvexTest();
    
    // Create 1000 tasks
    const startTime = Date.now();
    for (let i = 0; i < 1000; i++) {
      await t.mutation(internal.scraping.queue.addTask, {
        jobId: 'test',
        type: 'player_profile',
        entityId: 'test',
        entityName: `Player ${i}`,
        scheduledFor: Date.now(),
        attempts: 0,
        maxAttempts: 5
      });
    }
    const endTime = Date.now();
    
    expect(endTime - startTime).toBeLessThan(10000); // Under 10 seconds
  });
  
  it('should query next tasks in <100ms', async () => {
    const t = new ConvexTest();
    
    const startTime = Date.now();
    await t.query(internal.scraping.queue.getNextTasks, { limit: 10 });
    const endTime = Date.now();
    
    expect(endTime - startTime).toBeLessThan(100);
  });
});
```

---

## 📊 MONITORING & ALERTING

### Convex Dashboard Queries

```typescript
// convex/monitoring/dashboard.ts
import { query } from "../_generated/server";
import { v } from "convex/values";

/**
 * Get current system health status
 */
export const getSystemHealth = query({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const last24h = now - (24 * 60 * 60 * 1000);
    
    // Active jobs
    const activeJobs = await ctx.db
      .query("scraping_jobs")
      .filter(q => q.eq(q.field("status"), "in_progress"))
      .collect();
    
    // Pending tasks
    const pendingTasks = await ctx.db
      .query("scraping_queue")
      .filter(q => q.eq(q.field("status"), "pending"))
      .collect();
    
    // Failed tasks (last 24h)
    const failedTasks = await ctx.db
      .query("scraping_queue")
      .filter(q => q.eq(q.field("status"), "failed"))
      .collect();
    
    const recentFailed = failedTasks.filter(t => 
      (t.completedAt || 0) > last24h
    );
    
    // Rate limit status
    const rateLimitStates = await ctx.db
      .query("rate_limit_state")
      .collect();
    
    // Unacknowledged alerts
    const unackAlerts = await ctx.db
      .query("scraping_alerts")
      .filter(q => q.eq(q.field("acknowledged"), false))
      .collect();
    
    // Success rate (last 24h)
    const completedTasks = await ctx.db
      .query("scraping_queue")
      .filter(q => q.eq(q.field("status"), "completed"))
      .collect();
    
    const recentCompleted = completedTasks.filter(t =>
      (t.completedAt || 0) > last24h
    );
    
    const successRate = recentCompleted.length / 
      (recentCompleted.length + recentFailed.length);
    
    return {
      status: unackAlerts.some(a => a.severity === "critical") ? "critical" :
              unackAlerts.some(a => a.severity === "error") ? "degraded" :
              "healthy",
      activeJobs: activeJobs.length,
      pendingTasks: pendingTasks.length,
      failedTasksLast24h: recentFailed.length,
      successRate: isNaN(successRate) ? 1.0 : successRate,
      rateLimits: rateLimitStates.map(rl => ({
        source: rl.source,
        blocked: rl.blockedUntil ? rl.blockedUntil > now : false,
        blockedUntil: rl.blockedUntil,
        consecutiveErrors: rl.consecutiveErrors
      })),
      alerts: {
        total: unackAlerts.length,
        critical: unackAlerts.filter(a => a.severity === "critical").length,
        errors: unackAlerts.filter(a => a.severity === "error").length,
        warnings: unackAlerts.filter(a => a.severity === "warning").length
      }
    };
  }
});

/**
 * Get detailed job status
 */
export const getJobDetails = query({
  args: { jobId: v.id("scraping_jobs") },
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.jobId);
    if (!job) return null;
    
    const tasks = await ctx.db
      .query("scraping_queue")
      .filter(q => q.eq(q.field("jobId"), args.jobId))
      .collect();
    
    const byStatus = {
      pending: tasks.filter(t => t.status === "pending").length,
      processing: tasks.filter(t => t.status === "processing").length,
      completed: tasks.filter(t => t.status === "completed").length,
      failed: tasks.filter(t => t.status === "failed").length,
      rate_limited: tasks.filter(t => t.status === "rate_limited").length,
      skipped: tasks.filter(t => t.status === "skipped").length
    };
    
    const avgDuration = tasks
      .filter(t => t.completedAt && t.processingStartedAt)
      .map(t => t.completedAt! - t.processingStartedAt!)
      .reduce((sum, d) => sum + d, 0) / tasks.length;
    
    return {
      job,
      tasks: {
        total: tasks.length,
        byStatus,
        avgDuration: isNaN(avgDuration) ? 0 : avgDuration
      },
      estimatedCompletion: estimateCompletion(job, tasks)
    };
  }
});

function estimateCompletion(job: any, tasks: any[]): number | null {
  const completed = tasks.filter(t => t.status === "completed").length;
  const total = tasks.length;
  
  if (completed === 0) return null;
  
  const elapsed = Date.now() - (job.startedAt || job.scheduledFor);
  const rate = completed / elapsed;
  const remaining = total - completed;
  
  return Date.now() + (remaining / rate);
}
```

---

### Admin UI Components

```typescript
// app/admin/scraping/page.tsx
'use client';

import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';

export default function ScrapingDashboard() {
  const health = useQuery(api.monitoring.dashboard.getSystemHealth);
  
  if (!health) return <div>Loading...</div>;
  
  return (
    <div className="p-6 space-y-6">
      {/* Status Overview */}
      <div className="grid grid-cols-4 gap-4">
        <StatCard
          title="System Status"
          value={health.status}
          status={health.status}
        />
        <StatCard
          title="Active Jobs"
          value={health.activeJobs}
        />
        <StatCard
          title="Pending Tasks"
          value={health.pendingTasks}
        />
        <StatCard
          title="Success Rate (24h)"
          value={`${(health.successRate * 100).toFixed(1)}%`}
          status={health.successRate > 0.95 ? 'healthy' : 'degraded'}
        />
      </div>
      
      {/* Rate Limit Status */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-bold mb-4">Rate Limit Status</h2>
        {health.rateLimits.map(rl => (
          <div key={rl.source} className="flex justify-between items-center mb-2">
            <span className="font-medium">{rl.source}</span>
            {rl.blocked ? (
              <span className="text-red-600">
                Blocked until {new Date(rl.blockedUntil!).toLocaleTimeString()}
              </span>
            ) : (
              <span className="text-green-600">✓ Active</span>
            )}
          </div>
        ))}
      </div>
      
      {/* Alerts */}
      {health.alerts.total > 0 && (
        <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4">
          <div className="flex">
            <div className="ml-3">
              <p className="text-sm text-yellow-700">
                {health.alerts.critical} critical, {health.alerts.errors} errors, {health.alerts.warnings} warnings
              </p>
            </div>
          </div>
        </div>
      )}
      
      {/* Manual Actions */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-bold mb-4">Manual Actions</h2>
        <div className="space-x-4">
          <button className="px-4 py-2 bg-blue-600 text-white rounded">
            Force Refresh League
          </button>
          <button className="px-4 py-2 bg-gray-600 text-white rounded">
            Retry Failed Tasks
          </button>
          <button className="px-4 py-2 bg-red-600 text-white rounded">
            Clear Rate Limit Block
          </button>
        </div>
      </div>
    </div>
  );
}
```

---

### Alert Notifications

```typescript
// convex/notifications/alerts.ts
import { internalAction } from "../_generated/server";
import { v } from "convex/values";

/**
 * Send alert notifications via various channels
 */
export const sendAlert = internalAction({
  args: {
    alertId: v.id("scraping_alerts")
  },
  handler: async (ctx, args) => {
    const alert = await ctx.runQuery(internal.scraping.alerts.get, {
      id: args.alertId
    });
    
    if (!alert) return;
    
    const notifications = [];
    
    // Email (critical and errors)
    if (alert.severity === "critical" || alert.severity === "error") {
      await sendEmail({
        to: process.env.ADMIN_EMAIL!,
        subject: `[${alert.severity.toUpperCase()}] VibeFit Scraping Alert`,
        body: formatAlertEmail(alert)
      });
      notifications.push("email");
    }
    
    // Slack (all severities)
    if (process.env.SLACK_WEBHOOK_URL) {
      await sendSlackNotification(process.env.SLACK_WEBHOOK_URL, alert);
      notifications.push("slack");
    }
    
    // SMS (critical only)
    if (alert.severity === "critical" && process.env.TWILIO_PHONE_NUMBER) {
      await sendSMS({
        to: process.env.ADMIN_PHONE!,
        body: `VibeFit CRITICAL: ${alert.message}`
      });
      notifications.push("sms");
    }
    
    // Update alert with notifications sent
    await ctx.runMutation(internal.scraping.alerts.updateNotifications, {
      alertId: args.alertId,
      notifications
    });
  }
});

async function sendEmail(data: any) {
  // Use Resend or SendGrid
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: 'alerts@vibefit.com',
      to: data.to,
      subject: data.subject,
      html: data.body
    })
  });
  
  return response.json();
}

async function sendSlackNotification(webhookUrl: string, alert: any) {
  const color = {
    critical: 'danger',
    error: 'warning',
    warning: 'warning',
    info: 'good'
  }[alert.severity];
  
  await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      attachments: [{
        color,
        title: `[${alert.severity.toUpperCase()}] Scraping Alert`,
        text: alert.message,
        fields: [
          {
            title: 'Category',
            value: alert.category,
            short: true
          },
          {
            title: 'Time',
            value: new Date(alert._creationTime).toISOString(),
            short: true
          }
        ]
      }]
    })
  });
}

async function sendSMS(data: any) {
  // Use Twilio
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  
  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({
        From: process.env.TWILIO_PHONE_NUMBER!,
        To: data.to,
        Body: data.body
      })
    }
  );
  
  return response.json();
}

function formatAlertEmail(alert: any): string {
  return `
    <h2>Scraping Alert</h2>
    <p><strong>Severity:</strong> ${alert.severity}</p>
    <p><strong>Category:</strong> ${alert.category}</p>
    <p><strong>Message:</strong> ${alert.message}</p>
    <p><strong>Time:</strong> ${new Date(alert._creationTime).toISOString()}</p>
    
    ${alert.details ? `
      <h3>Details:</h3>
      <pre>${JSON.stringify(alert.details, null, 2)}</pre>
    ` : ''}
    
    <p><a href="${process.env.NEXT_PUBLIC_APP_URL}/admin/scraping">View Dashboard</a></p>
  `;
}
```

---

## 🚀 DEPLOYMENT GUIDE

### Phase 1: Database Migration

```bash
# 1. Add new tables to schema
# Edit convex/schema.ts to include all new tables

# 2. Push schema changes
npx convex dev

# 3. Verify tables created
# Check Convex dashboard
```

---

### Phase 2: Deploy Core Components

```typescript
// Deploy order:
1. Rate limit manager (convex/scraping/rateLimit.ts)
2. Queue manager (convex/scraping/queue.ts)
3. Job manager (convex/scraping/jobs.ts)
4. Scheduler (convex/scraping/scheduler.ts)
5. Processor (convex/scraping/processor.ts)
6. Analytics (convex/analytics/careerStats.ts)

// Test each in isolation before proceeding
```

---

### Phase 3: Configure Cron Jobs

```typescript
// convex/crons.ts
import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Every Monday at 2am UTC - Detect and schedule jobs
crons.weekly(
  "detect-matchday-updates",
  {
    hourUTC: 2,
    minuteUTC: 0,
    dayOfWeek: "monday"
  },
  internal.scraping.scheduler.detectAndScheduleJobs
);

// Every 30 seconds - Process queue
crons.interval(
  "process-scraping-queue",
  { seconds: 30 },
  internal.scraping.processor.processQueue
);

// Every hour - Cleanup old alerts
crons.hourly(
  "cleanup-old-alerts",
  { minuteUTC: 0 },
  internal.scraping.alerts.cleanupOld
);

export default crons;
```

---

### Phase 4: Historical Backfill

```bash
# Run one-time script to backfill historical data
# Start with one team to test

npx tsx scripts/backfill-historical-data.ts --team "Arsenal" --years 10

# If successful, run for all teams
npx tsx scripts/backfill-historical-data.ts --all --years 10
```

---

### Phase 5: Enable Monitoring

```bash
# 1. Set up environment variables
echo "ADMIN_EMAIL=your@email.com" >> .env.local
echo "SLACK_WEBHOOK_URL=https://hooks.slack.com/..." >> .env.local
echo "RESEND_API_KEY=re_..." >> .env.local

# 2. Deploy admin dashboard
# Build and deploy Next.js app with admin routes

# 3. Test alerting
# Manually trigger a test alert
```

---

## 💰 COST ESTIMATES

### Convex Free Tier
- **1M function calls/month**
- **1GB database storage**
- **10GB bandwidth**

### Expected Usage (Premier League only)
- **520 players × 38 matchdays = 19,760 profiles/season**
- **Weekly updates = ~520 profiles × 52 weeks = 27,040 function calls/year**
- **Storage**: ~100MB (well within limit)

### At Scale (10 leagues)
- **5,200 players × 38 matchdays = 197,600 profiles/season**
- **Weekly updates = ~270,000 function calls/year**
- **Storage**: ~1GB
- **Cost**: $25-50/month (Convex Pro plan)

---

## 🔐 SECURITY CONSIDERATIONS

### 1. Rate Limit Protection
- Never bypass rate limits programmatically
- Use exponential backoff
- Respect robots.txt

### 2. API Keys
- Store all keys in environment variables
- Never commit to git
- Rotate regularly

### 3. Admin Access
- Implement authentication for admin dashboard
- Use Clerk or Auth0
- Audit log all manual actions

### 4. Data Validation
- Sanitize all scraped data before storing
- Validate data types and ranges
- Detect anomalies (e.g., player with 1000 goals)

---

## 📝 RUNBOOK: Common Operations

### Manual Trigger: Force League Refresh

```typescript
// Admin UI action
const forceLeagueRefresh = useMutation(api.scraping.jobs.createManual);

// Call it
await forceLeagueRefresh({
  league: "Premier League",
  type: "full", // Refresh all teams, not just those that played
  priority: 1
});
```

### Clear Rate Limit Block

```typescript
// Emergency override when you know you're not actually blocked
const clearBlock = useMutation(api.scraping.rateLimit.clearBlock);

await clearBlock({ source: "fbref" });
```

### Retry Failed Tasks

```typescript
// Retry all failed tasks from a job
const retryFailed = useMutation(api.scraping.queue.retryFailedTasks);

await retryFailed({ jobId: "..." });
```

### Backfill Single Player

```typescript
// Import historical data for one player
const backfillPlayer = useMutation(api.scraping.jobs.createBackfill);

await backfillPlayer({
  playerId: "...",
  years: 10 // How many years back to scrape
});
```

---

## 🎯 SUCCESS CRITERIA

### Week 1: Foundation
- ✅ All new tables created
- ✅ Rate limit manager working
- ✅ Queue system functional
- ✅ Can process 1 team successfully

### Week 2: Automation
- ✅ Cron jobs running
- ✅ Auto-detection working
- ✅ Full EPL update completes successfully
- ✅ No manual intervention needed

### Week 3: Analytics
- ✅ Career stats computed
- ✅ Trajectory detection accurate
- ✅ Form trends visible in UI

### Week 4: Scale
- ✅ Multi-league support
- ✅ Historical backfill complete
- ✅ Admin dashboard operational
- ✅ Alerting system active

---

## 📚 REFERENCES

- Convex Docs: https://docs.convex.dev
- FBRef Structure: (internal analysis from audit)
- Rate Limiting Best Practices: RFC 6585
- Time Series Analysis: (for trajectory detection)
- Exponential Backoff: https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/

---

## 🎉 CONCLUSION

This system transforms VibeFit from a static tactical analyzer into a **living, breathing intelligence platform** that:

1. **Autonomously updates** every week without manual intervention
2. **Preserves history** for deep analytical insights
3. **Predicts trajectories** to find undervalued talent
4. **Scales globally** across all major leagues
5. **Operates economically** within serverless infrastructure

**Next Steps:**
1. Review this document
2. Start with Phase 1 (database migration)
3. Test each component in isolation
4. Deploy incrementally
5. Monitor closely in first few weeks

**Good luck building the future of football analytics! ⚽🚀**

