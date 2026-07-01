import axios from "axios";
import * as cheerio from "cheerio";

async function test() {
  const url = 'https://fbref.com/en/matches/a071faa8/Liverpool-Bournemouth-August-15-2025-Premier-League';
  const { data: html } = await axios.get(url, { 
    headers: { 'User-Agent': 'Mozilla/5.0 VibeFit' }, 
    timeout: 20000 
  });
  
  const $ = cheerio.load(html);
  
  console.log("\n=== Looking for formations ===\n");
  
  // Check table headers
  $('table caption, table thead th').each((_, el) => {
    const text = $(el).text().trim();
    if (text.includes('(') && text.includes('-')) {
      console.log("Table header:", text);
    }
  });
  
  // Check for team names with formations in parentheses
  const match = html.match(/(\w[\w\s]+)\s+\(([0-9-]+)\)/g);
  if (match) {
    console.log("\nRegex matches:", match.slice(0, 4));
  }
  
  // Try specific selectors
  console.log("\n=== Scorebox info ===");
  $('.scorebox strong').each((_, el) => {
    console.log($(el).text());
  });
}

test().catch(console.error);

