import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";

type Row = Record<string, string>;
type NumMap = Record<string, number>;

const DATA_DIR = "data/fbref/2025-26/epl";
const IN = {
  passing: path.join(DATA_DIR, "passing.csv"),
  defense: path.join(DATA_DIR, "defense.csv"),
  possession: path.join(DATA_DIR, "possession.csv"),
  shooting: path.join(DATA_DIR, "shooting.csv"),
  pass_types: path.join(DATA_DIR, "pass_types.csv"),
};
const OUT = {
  json: path.join(DATA_DIR, "profiles.per90.json"),
  csv:  path.join(DATA_DIR, "profiles.per90.csv"),
};

function readCSV(p: string): Row[] {
  if (!fs.existsSync(p)) throw new Error(`Missing file: ${p}`);
  const raw = fs.readFileSync(p, "utf8");
  return parse(raw, { columns: true, skip_empty_lines: true, bom: true }) as Row[];
}

function num(v?: string) {
  if (!v) return 0;
  const x = v.replaceAll("%","").replaceAll(",","").trim();
  const n = Number(x);
  return Number.isFinite(n) ? n : 0;
}

function key(player: string, squad: string) {
  return `${player}__${squad}`;
}

function pick(row: Row, cols: string[]): NumMap {
  const out: NumMap = {};
  for (const c of cols) out[c] = num(row[c]);
  return out;
}

function per90(value: number, minutes: number) {
  return minutes > 0 ? (value / minutes) * 90 : 0;
}

// Minimal column sets to start (add more later as needed)
const COLS = {
  base: ["Player", "Squad", "90s"],
  passing: ["PrgP","KP","1/3","PPA","CrsPA"],
  pass_types: ["Crs","Sw","TB"],
  defense: ["Tkl","TklW","Def 3rd","Mid 3rd","Att 3rd","Int","Blocks","Clr","Err"],
  possession: ["Touches","Def 3rd","Mid 3rd","Att 3rd","Att Pen","Carries","PrgC","TotDist","PrgDist","Att","Succ"],
  shooting: ["Sh","SoT","Gls"],
};

function loadSection(rows: Row[], section: keyof typeof COLS) {
  const out = new Map<string, { mins: number; vals: NumMap; player: string; squad: string }>();
  for (const r of rows) {
    const player = r["Player"] ?? "";
    const squad = r["Squad"] ?? "";
    const mins = num(r["90s"]) * 90; // Convert 90s to minutes
    const k = key(player, squad);
    const vals = pick(r, COLS[section as "passing"|"pass_types"|"defense"|"possession"|"shooting"]);
    if (!out.has(k)) out.set(k, { mins, vals, player, squad });
    else {
      const cur = out.get(k)!;
      cur.mins = Math.max(cur.mins, mins); // keep max seen minutes
      Object.entries(vals).forEach(([c, v]) => cur.vals[c] = v); // overwrite/merge
    }
  }
  return out;
}

function toPer90(vals: NumMap, mins: number, rename: Record<string,string>) {
  const out: Record<string, number> = {};
  for (const [k,v] of Object.entries(vals)) {
    const newK = rename[k] ?? k;
    out[`${newK}_per90`] = per90(v, mins);
  }
  return out;
}

async function main() {
  // 1) Read
  const pass = loadSection(readCSV(IN.passing), "passing");
  const ptypes = loadSection(readCSV(IN.pass_types), "pass_types");
  const def  = loadSection(readCSV(IN.defense), "defense");
  const poss = loadSection(readCSV(IN.possession), "possession");
  const shot = loadSection(readCSV(IN.shooting), "shooting");

  // 2) Merge keys
  const keys = new Set<string>([...pass.keys(), ...ptypes.keys(), ...def.keys(), ...poss.keys(), ...shot.keys()]);

  // 3) Build per90 profiles
  const rowsOut: any[] = [];
  for (const k of keys) {
    const p = pass.get(k);
    const d = def.get(k);
    const o = poss.get(k);
    const s = shot.get(k);

    // Prefer whichever section had minutes; fall back to others
    const minutes = Math.max(p?.mins ?? 0, d?.mins ?? 0, o?.mins ?? 0, s?.mins ?? 0);
    const player  = p?.player ?? d?.player ?? o?.player ?? s?.player ?? "";
    const squad   = p?.squad  ?? d?.squad  ?? o?.squad  ?? s?.squad  ?? "";

    // Skip tiny samples by default (tweak threshold)
    if (minutes < 600) continue;

    const per90_pass = toPer90(p?.vals ?? {}, minutes, {
      "PrgP":"prog_passes","KP":"key_passes","1/3":"passes_final_third","PPA":"passes_pen_area",
      "CrsPA":"crosses_pen_area"
    });
    const per90_pt = toPer90(ptypes.get(k)?.vals ?? {}, minutes, {
      "Crs":"crosses",
      "Sw":"switches",
      "TB":"through_balls"
    });
    const defVals = d?.vals ?? {};
    const per90_def = toPer90(d?.vals ?? {}, minutes, {
      "Tkl":"tackles",
      "TklW":"tackles_won",
      "Int":"interceptions",
      "Blocks":"blocks",
      "Clr":"clearances",
      "Err":"errors"
    });
    
    // Add pressing estimates from tackle zones
    per90_def["press_def_3rd_per90"] = per90(defVals["Def 3rd"] ?? 0, minutes);
    per90_def["press_mid_3rd_per90"] = per90(defVals["Mid 3rd"] ?? 0, minutes);
    per90_def["press_att_3rd_per90"] = per90(defVals["Att 3rd"] ?? 0, minutes);
    
    // Add synthetic total pressures (tackles + interceptions as proxy for defensive actions)
    const totalPressuresEst = (defVals["Tkl"] ?? 0) + (defVals["Int"] ?? 0);
    const pressuresSuccessEst = (defVals["TklW"] ?? 0) + (defVals["Int"] ?? 0);
    per90_def["pressures_per90"] = per90(totalPressuresEst, minutes);
    per90_def["pressures_success_per90"] = per90(pressuresSuccessEst, minutes);
    const per90_poss = toPer90(o?.vals ?? {}, minutes, {
      "Touches":"touches_total","Def 3rd":"touches_def_3rd","Mid 3rd":"touches_mid_3rd",
      "Att 3rd":"touches_att_3rd","Att Pen":"touches_att_pen","Carries":"carries",
      "PrgC":"prog_carries","TotDist":"carry_total_dist","PrgDist":"carry_prog_dist",
      "Att":"takeons_att","Succ":"takeons_succ"
    });
    const per90_shot = toPer90(s?.vals ?? {}, minutes, {
      "Sh":"shots","SoT":"shots_on_target","Gls":"goals"
    });

    const merged = {
      player, squad, minutes,
      ...per90_pass, ...per90_pt, ...per90_def, ...per90_poss, ...per90_shot
    };
    rowsOut.push(merged);
  }

  // 4) Write JSON + CSV
  fs.writeFileSync(OUT.json, JSON.stringify(rowsOut, null, 2), "utf8");

  // CSV
  const headers = Array.from(
    rowsOut.reduce((set, r) => { Object.keys(r).forEach(k => set.add(k)); return set; }, new Set<string>(["player","squad","minutes"]))
  );
  const csv = [headers.join(","), ...rowsOut.map(r => headers.map(h => r[h] ?? "").join(","))].join("\n");
  fs.writeFileSync(OUT.csv, csv, "utf8");

  console.log(`Wrote ${rowsOut.length} profiles ->`);
  console.log(` - ${OUT.json}`);
  console.log(` - ${OUT.csv}`);
}

main().catch(e => { console.error(e); process.exit(1); });

