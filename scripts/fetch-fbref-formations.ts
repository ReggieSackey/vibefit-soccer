import fs from "node:fs";
import path from "node:path";
import axios from "axios";
import * as cheerio from "cheerio";

const UA = { headers: { "User-Agent": "Mozilla/5.0 VibeFit" }, timeout: 20000 };
const OUT = "data/fbref/2025-26/epl/formations.json";

function sleep(ms:number){ return new Promise(r=>setTimeout(r,ms)); }

async function getMatchUrls(scheduleUrl:string){
  const { data: html } = await axios.get(scheduleUrl, UA);
  const $ = cheerio.load(html);
  const out: string[] = [];
  $("a[href^='/en/matches/']").each((_,a)=>{
    const href = $(a).attr("href")!;
    if (/^\/en\/matches\/[A-Za-z0-9-]+\/.+/.test(href)) out.push("https://fbref.com"+href);
  });
  return Array.from(new Set(out));
}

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
  // Team names appear in scorebox divs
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

async function fetchFormations(matchUrl:string, retries = 3): Promise<Array<{team:string, f:string}>>{
  for (let i = 0; i < retries; i++) {
    try {
      const { data: html } = await axios.get(matchUrl, UA);
      const $ = cheerio.load(html);
      const teams = getTeams($);
      const forms = findTwoFormations(html);
      if (teams.length === 2 && forms.length === 2) return [{ team: teams[0], f: forms[0] }, { team: teams[1], f: forms[1] }];
      if (teams.length === 2 && forms.length === 1) return [{ team: teams[0], f: forms[0] }, { team: teams[1], f: forms[0] }];
      return [];
    } catch (err: any) {
      if (err.response?.status === 429 && i < retries - 1) {
        const waitTime = Math.pow(2, i) * 30000; // 30s, 60s, 120s
        console.log(`Rate limited. Waiting ${waitTime/1000}s...`);
        await sleep(waitTime);
      } else {
        throw err;
      }
    }
  }
  return [];
}

(async function main(){
  const scheduleUrl = process.argv[2];
  if (!scheduleUrl) { console.error("Usage: tsx scripts/fetch-fbref-formations.ts <SCHEDULE_URL>"); process.exit(1); }

  fs.mkdirSync(path.dirname(OUT), { recursive: true });

  const matches = await getMatchUrls(scheduleUrl);
  console.log(`Found ${matches.length} matches to scrape`);
  const counts: Record<string, Record<string, number>> = {};
  let i=0;
  for (const m of matches){
    try {
      const items = await fetchFormations(m);
      for (const { team, f } of items){
        counts[team] ??= {};
        counts[team][f] = (counts[team][f] ?? 0) + 1;
      }
      if (items.length > 0) {
        console.log(`✓ Match ${i+1}: ${items.map(x => x.team + ' ' + x.f).join(' vs ')}`);
      }
    } catch (err: any) {
      console.log(`✗ Match ${i+1}: ${err.message}`);
    }
    i++; 
    if (i < matches.length) await sleep(8000); // 8 seconds between requests
  }

  // normalize to frequencies
  const freqs: Record<string, Record<string, number>> = {};
  for (const [team, fm] of Object.entries(counts)){
    const total = Object.values(fm).reduce((a,b)=>a+b,0) || 1;
    freqs[team] = Object.fromEntries(Object.entries(fm).map(([k,v])=>[k, +(v/total).toFixed(3)]));
  }
  fs.writeFileSync(OUT, JSON.stringify(freqs, null, 2), "utf8");
  console.log(`Wrote ${OUT}`);
})();

