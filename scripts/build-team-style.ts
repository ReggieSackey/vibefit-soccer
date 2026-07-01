// scripts/build-team-style.ts
import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
type Row = Record<string,string>;
const IN = "data/fbref/2025-26/epl/profiles.per90.csv";
const OUT = "data/fbref/2025-26/epl/team_styles.json";
const num = (v?: string) => (v ? Number(v) : 0);

function zscale(vals: number[]) {
  const m = vals.reduce((a,b)=>a+b,0)/Math.max(vals.length,1);
  const s = Math.sqrt(vals.reduce((a,b)=>a+(b-m)*(b-m),0)/Math.max(vals.length,1)) || 1;
  return { z: (x:number)=> (x-m)/s };
}
function norm01(z: number) { const t = Math.max(-2.5, Math.min(2.5, z)); return (t + 2.5) / 5; }

(function main(){
  const csv = fs.readFileSync(IN, "utf8");
  const rows: Row[] = parse(csv, { columns: true, skip_empty_lines: true });

  const byTeam = new Map<string, Row[]>();
  for (const r of rows) { const s = r.squad; if (!byTeam.has(s)) byTeam.set(s, []); byTeam.get(s)!.push(r); }

  // team agg = sum(player per90) / 11  (quick, stable; refine later with minutes weights)
  const agg = (rs:Row[], k:string) => rs.reduce((a,r)=> a + num(r[k]), 0) / 11;

  const raw = Array.from(byTeam, ([squad, rs]) => ({
    squad,
    progP:  agg(rs,"prog_passes_per90"),
    progC:  agg(rs,"prog_carries_per90"),
    kp90:   agg(rs,"key_passes_per90"),
    pressA3:agg(rs,"press_att_3rd_per90"),
    pressTot:agg(rs,"pressures_per90"),
    xg90:   agg(rs,"xg_per90"),
    crs90:  agg(rs,"crosses_per90"),
    sw90:   agg(rs,"switches_per90"),
    ppa90:  agg(rs,"passes_pen_area_per90"),
  }));

  const cols = ["pressA3","pressTot","progP","progC","crs90","sw90","ppa90"] as const;
  const zs = Object.fromEntries(cols.map(c => [c, zscale(raw.map(r => r[c]))]));

  const out = raw.map(r => {
    const press = norm01(0.6*zs.pressA3.z(r.pressA3) + 0.4*zs.pressTot.z(r.pressTot));
    const directness = norm01(0.6*zs.progP.z(r.progP) + 0.4*zs.progC.z(r.progC));
    const width = norm01(0.6*zs.crs90.z(r.crs90) + 0.4*zs.sw90.z(r.sw90));
    const restDefenseRisk = norm01(0.5*zs.pressA3.z(r.pressA3) + 0.5*zs.ppa90.z(r.ppa90));
    return {
      team: r.squad,
      metrics: {
        prog_passes_90: r.progP, prog_carries_90: r.progC, key_passes_90: r.kp90,
        pressures_att_3rd_90: r.pressA3, pressures_total_90: r.pressTot,
        crosses_90: r.crs90, switches_90: r.sw90, passes_pen_area_90: r.ppa90, xg_90: r.xg90
      },
      sliders: { press, directness, width, restDefenseRisk },
      formationFreq: {},
      computedAt: Date.now()
    };
  });

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2), "utf8");
  console.log(`Wrote ${out.length} team styles -> ${OUT}`);
})();

