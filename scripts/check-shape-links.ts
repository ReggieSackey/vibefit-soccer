// Compare two different things per league, across the 2026/2027 season:
//   - slots that have a player NAME (what the club page displays)
//   - slots that have a playerId (a warehouse record, needed for fit scoring)
// Run: npx tsx scripts/check-shape-links.ts
import { execSync } from "node:child_process";

const SEASONS: Record<string, string> = {
  "Premier League": "jh79pp73xtrnpfqm1ash79hzx98jfywb",
  "La Liga": "jh737dhcp7j5jd3qsh63kbxkf18k6fyd",
  Bundesliga: "jh7cf3d1trrw1dvrzqe0fnhyv58k67kv",
  "Serie A": "jh7fxjvbqbgjw08dq5ykppd9rx8k7ayc",
  "Ligue 1": "jh72zf5m639gdfagy1zbn3zd2s8k7n8e",
};

type Slot = { code: string; player?: string; playerId?: string };
type Row = { teamId: string; observedShape?: { formation: string; slots: Slot[] } };

function fetchRows(seasonId: string): Row[] {
  const out = execSync(`npx convex run teamSeasonStyles:listForSeason '{"seasonId":"${seasonId}"}'`, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  return JSON.parse(out.slice(out.indexOf("["))) as Row[];
}

console.log(
  `${"league".padEnd(16)} ${"clubs".padStart(5)} ${"slots".padStart(5)}  ${"has name".padStart(
    8
  )}  ${"has player record".padStart(17)}`
);
for (const [league, seasonId] of Object.entries(SEASONS)) {
  const rows = fetchRows(seasonId).filter((r) => r.observedShape);
  const slots = rows.flatMap((r) => r.observedShape!.slots);
  const withName = slots.filter((s) => s.player).length;
  const withRecord = slots.filter((s) => s.playerId).length;
  const pct = (n: number) => (slots.length ? `${((n / slots.length) * 100).toFixed(1)}%` : "n/a");
  console.log(
    `${league.padEnd(16)} ${String(rows.length).padStart(5)} ${String(slots.length).padStart(
      5
    )}  ${pct(withName).padStart(8)}  ${pct(withRecord).padStart(17)}`
  );
}
