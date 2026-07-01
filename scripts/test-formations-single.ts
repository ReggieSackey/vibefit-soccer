import axios from "axios";
import * as cheerio from "cheerio";

const UA = { headers: { "User-Agent": "Mozilla/5.0 VibeFit" }, timeout: 20000 };

function findTwoFormations(html:string){
  // Match formations in format "Team Name (4-2-3-1)"
  const found: string[] = [];
  
  // Pattern: Team Name (formation) in table headers
  const teamFormationPattern = /\|\s*([A-Za-z\s']+)\s+\(([0-9-]+)\)/g;
  let match;
  while ((match = teamFormationPattern.exec(html)) && found.length < 2) {
    found.push(match[2]);
  }
  
  if (found.length >= 2) return found;
  
  // Fallback patterns
  const patterns = [
    /Formation:\s*([0-9](?:-[0-9])+)/gi,
    />\s*Formation\s*<\/(?:strong|b)>\s*:\s*([0-9](?:-[0-9])+)/gi,
    /data-stat="formation"[^>]*>\s*([0-9](?:-[0-9])+)\s*</gi,
    /\(([0-9]-[0-9]-[0-9]-[0-9])\)/g,
    /\(([0-9]-[0-9]-[0-9])\)/g
  ];
  
  for (const re of patterns){
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) && found.length < 2) found.push(m[1]);
    if (found.length >= 2) break;
  }
  return found;
}

function getTeams($:cheerio.CheerioAPI){
  const names: string[] = [];
  $(".scorebox > div").each((_,el)=>{
    const teamLink = $(el).find("strong a, div a").first();
    const t = teamLink.text().trim();
    if (t && !t.includes('Page') && !t.includes('Match') && !names.includes(t)) {
      names.push(t);
    }
  });
  return names.slice(0,2);
}

async function test() {
  const url = "https://fbref.com/en/matches/a071faa8/Liverpool-Bournemouth-August-15-2025-Premier-League";
  
  console.log("Testing formation extraction...\n");
  console.log("URL:", url);
  
  try {
    const { data: html } = await axios.get(url, UA);
    const $ = cheerio.load(html);
    
    const teams = getTeams($);
    console.log("Teams found:", teams);
    
    const forms = findTwoFormations(html);
    console.log("Formations found:", forms);
    
    if (teams.length === 2 && forms.length === 2) {
      console.log("\n✅ SUCCESS!");
      console.log(`${teams[0]} (${forms[0]}) vs ${teams[1]} (${forms[1]})`);
    } else {
      console.log("\n⚠️  Incomplete data");
      console.log(`Found ${teams.length} teams and ${forms.length} formations`);
    }
  } catch (err: any) {
    if (err.response?.status === 429) {
      console.error("\n❌ Rate limited (429). Wait a bit longer.");
      console.error(`Retry-After: ${err.response.headers['retry-after']} seconds`);
    } else {
      console.error("\n❌ Error:", err.message);
    }
  }
}

test();

