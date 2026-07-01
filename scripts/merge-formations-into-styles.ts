import fs from "node:fs";
import path from "node:path";

const STYLES = "data/fbref/2025-26/epl/team_styles.json";
const FORMS  = "data/fbref/2025-26/epl/formations.json";

// Map team_styles.json names → formations.json names
const TEAM_NAME_REVERSE_MAP: Record<string, string> = {
  "Manchester Utd": "Manchester United",
  "West Ham": "West Ham United",
  "Newcastle Utd": "Newcastle United",
  "Nott'ham Forest": "Nottingham Forest",
  "Brighton": "Brighton & Hove Albion",
  "Wolves": "Wolverhampton Wanderers",
  "Tottenham": "Tottenham Hotspur",
  "Bournemouth": "Bournemouth",
  "Aston Villa": "Aston Villa",
  "Chelsea": "Chelsea",
  "Fulham": "Fulham",
  "Brentford": "Brentford",
  "Everton": "Everton",
  "Crystal Palace": "Crystal Palace",
  "Arsenal": "Arsenal",
  "Liverpool": "Liverpool",
  "Manchester City": "Manchester City",
  "Leeds United": "Leeds United",
  "Burnley": "Burnley",
  "Sunderland": "Sunderland",
};

function normalizeToFormationsName(stylesName: string): string {
  return TEAM_NAME_REVERSE_MAP[stylesName] || stylesName;
}

(function main(){
  if (!fs.existsSync(STYLES)) { console.error("team_styles.json missing"); process.exit(1); }
  if (!fs.existsSync(FORMS))  { console.error("formations.json missing"); process.exit(1); }

  const styles = JSON.parse(fs.readFileSync(STYLES,"utf8"));
  const forms  = JSON.parse(fs.readFileSync(FORMS,"utf8"));

  const out = styles.map((t:any) => {
    const formationsName = normalizeToFormationsName(t.team);
    const freq = forms[formationsName] || {};
    
    if (Object.keys(freq).length > 0) {
      console.log(`✅ ${t.team} → ${formationsName}: ${Object.keys(freq).length} formations`);
    } else {
      console.log(`⚠️  ${t.team} → No formation data found`);
    }
    
    return { ...t, formationFreq: freq };
  });

  fs.writeFileSync(STYLES, JSON.stringify(out, null, 2), "utf8");
  console.log("\n✅ Merged formation frequencies into team_styles.json");
})();

