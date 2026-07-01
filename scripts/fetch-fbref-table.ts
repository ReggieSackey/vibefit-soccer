import fs from "node:fs";
import path from "node:path";
import axios from "axios";
import * as cheerio from "cheerio";
import { Parser } from "json2csv";

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }

async function fetchTable(url: string, tableId: string) {
  const { data: html } = await axios.get(url, {
    timeout: 20000,
    headers: { "User-Agent": "Mozilla/5.0 (compatible; VibeFitBot/1.0)" }
  });
  const $ = cheerio.load(html);

  // FBref sometimes hides tables in HTML comments
  const comments = $("*").contents()
    .filter((_, el) => el.type === "comment")
    .toArray()
    .map((el: any) => el.data as string);

  let tableHtml: string | undefined;

  for (const c of comments) {
    if (c.includes(`id="${tableId}"`)) { tableHtml = c; break; }
  }
  if (!tableHtml) {
    const direct = $(`table#${tableId}`);
    if (direct.length) tableHtml = direct.toString();
  }
  if (!tableHtml) throw new Error(`Table ${tableId} not found at ${url}`);

  const $$ = cheerio.load(tableHtml);
  const headers = $$("#" + tableId + " thead tr").last()
    .find("th").map((_, th) => $$(th).text().trim()).get();

  const rows = $$("#" + tableId + " tbody tr").map((_, tr) => {
    const cells = $$(tr).find("th,td")
      .map((_, td) => $$(td).text().trim()).get();
    const row: Record<string, string> = {};
    headers.forEach((h, i) => { row[h.replaceAll("%","pct")] = cells[i] ?? ""; });
    return row;
  }).get();

  return rows as Array<Record<string,string>>;
}

async function main() {
  const [ , , url, tableId, outPath ] = process.argv;
  if (!url || !tableId || !outPath) {
    console.error("Usage: tsx scripts/fetch-fbref-table.ts <url> <tableId> <out.csv>");
    process.exit(1);
  }
  const rows = await fetchTable(url, tableId);
  const csv = new Parser({ withBOM: true }).parse(rows);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, csv, "utf8");
  console.log(`Saved ${outPath} (${rows.length} rows)`);
  await sleep(3500); // be gentle
}

main().catch(e => { console.error(e.message); process.exit(1); });

