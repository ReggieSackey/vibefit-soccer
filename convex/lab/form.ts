/**
 * Recent form from FBRef Premier League match logs (2025-26).
 * formTrend = (last-5 output/90 − season output/90) / scale, clamped [-1, 1].
 *
 * Output per match:
 *   goals×1.5 + assists×1.2 + SoT×0.4 + shots×0.15
 *   + tackles_won×0.25 + interceptions×0.25 + crosses×0.1
 *
 * Full match dump: convex/lab/data/matchLogs.json
 */

export type LabMatchRow = {
  date: string;
  minutes: number;
  goals: number;
  assists: number;
  shots: number;
  shots_on_target: number;
  crosses: number;
  tackles_won: number;
  interceptions: number;
};

export type LabFormEntry = {
  fbrefId: string;
  matchCount: number;
  minutes: number;
  seasonOutputPer90: number;
  recentOutputPer90: number;
  formTrend: number;
  recentWindow: number;
  last5: LabMatchRow[];
};

/** Computed from live FBRef match logs — not hand-tuned. */
export const LAB_FORM: Record<string, LabFormEntry> = {
  amad: {
    "fbrefId": "9dc96f10",
    "matchCount": 32,
    "minutes": 2341,
    "seasonOutputPer90": 1.4551,
    "recentOutputPer90": 1.5436,
    "formTrend": 0.101,
    "recentWindow": 5,
    "last5": [
      {
        "assists": 0,
        "crosses": 1,
        "date": "2026-04-27",
        "goals": 0,
        "interceptions": 0,
        "minutes": 45,
        "shots": 3,
        "shots_on_target": 2,
        "tackles_won": 0
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-05-03",
        "goals": 0,
        "interceptions": 0,
        "minutes": 45,
        "shots": 0,
        "shots_on_target": 0,
        "tackles_won": 1
      },
      {
        "assists": 0,
        "crosses": 3,
        "date": "2026-05-09",
        "goals": 0,
        "interceptions": 0,
        "minutes": 74,
        "shots": 1,
        "shots_on_target": 0,
        "tackles_won": 0
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-05-17",
        "goals": 0,
        "interceptions": 0,
        "minutes": 90,
        "shots": 2,
        "shots_on_target": 1,
        "tackles_won": 0
      },
      {
        "assists": 1,
        "crosses": 1,
        "date": "2026-05-24",
        "goals": 0,
        "interceptions": 2,
        "minutes": 90,
        "shots": 2,
        "shots_on_target": 2,
        "tackles_won": 1
      }
    ]
  },
  bruno: {
    "fbrefId": "507c7bdf",
    "matchCount": 35,
    "minutes": 3063,
    "seasonOutputPer90": 2.737,
    "recentOutputPer90": 2.5757,
    "formTrend": -0.106,
    "recentWindow": 5,
    "last5": [
      {
        "assists": 1,
        "crosses": 6,
        "date": "2026-04-27",
        "goals": 0,
        "interceptions": 1,
        "minutes": 90,
        "shots": 0,
        "shots_on_target": 0,
        "tackles_won": 1
      },
      {
        "assists": 0,
        "crosses": 4,
        "date": "2026-05-03",
        "goals": 0,
        "interceptions": 1,
        "minutes": 89,
        "shots": 2,
        "shots_on_target": 1,
        "tackles_won": 0
      },
      {
        "assists": 0,
        "crosses": 5,
        "date": "2026-05-09",
        "goals": 0,
        "interceptions": 2,
        "minutes": 90,
        "shots": 2,
        "shots_on_target": 0,
        "tackles_won": 0
      },
      {
        "assists": 1,
        "crosses": 9,
        "date": "2026-05-17",
        "goals": 0,
        "interceptions": 0,
        "minutes": 90,
        "shots": 5,
        "shots_on_target": 1,
        "tackles_won": 2
      },
      {
        "assists": 1,
        "crosses": 4,
        "date": "2026-05-24",
        "goals": 1,
        "interceptions": 1,
        "minutes": 90,
        "shots": 1,
        "shots_on_target": 1,
        "tackles_won": 1
      }
    ]
  },
  casemiro: {
    "fbrefId": "4d224fe8",
    "matchCount": 34,
    "minutes": 2571,
    "seasonOutputPer90": 1.8046,
    "recentOutputPer90": 2.1989,
    "formTrend": 0.375,
    "recentWindow": 5,
    "last5": [
      {
        "assists": 0,
        "crosses": 3,
        "date": "2026-04-13",
        "goals": 1,
        "interceptions": 2,
        "minutes": 90,
        "shots": 2,
        "shots_on_target": 2,
        "tackles_won": 0
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-04-18",
        "goals": 0,
        "interceptions": 1,
        "minutes": 90,
        "shots": 0,
        "shots_on_target": 0,
        "tackles_won": 3
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-04-27",
        "goals": 1,
        "interceptions": 2,
        "minutes": 90,
        "shots": 3,
        "shots_on_target": 1,
        "tackles_won": 4
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-05-03",
        "goals": 0,
        "interceptions": 2,
        "minutes": 90,
        "shots": 1,
        "shots_on_target": 1,
        "tackles_won": 2
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-05-17",
        "goals": 0,
        "interceptions": 2,
        "minutes": 80,
        "shots": 3,
        "shots_on_target": 0,
        "tackles_won": 0
      }
    ]
  },
  dalot: {
    "fbrefId": "d9565625",
    "matchCount": 34,
    "minutes": 2614,
    "seasonOutputPer90": 1.0604,
    "recentOutputPer90": 0.6614,
    "formTrend": -0.587,
    "recentWindow": 5,
    "last5": [
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-04-13",
        "goals": 0,
        "interceptions": 0,
        "minutes": 21,
        "shots": 1,
        "shots_on_target": 0,
        "tackles_won": 1
      },
      {
        "assists": 0,
        "crosses": 2,
        "date": "2026-04-18",
        "goals": 0,
        "interceptions": 0,
        "minutes": 90,
        "shots": 0,
        "shots_on_target": 0,
        "tackles_won": 2
      },
      {
        "assists": 0,
        "crosses": 1,
        "date": "2026-04-27",
        "goals": 0,
        "interceptions": 0,
        "minutes": 90,
        "shots": 0,
        "shots_on_target": 0,
        "tackles_won": 0
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-05-03",
        "goals": 0,
        "interceptions": 1,
        "minutes": 90,
        "shots": 1,
        "shots_on_target": 0,
        "tackles_won": 1
      },
      {
        "assists": 0,
        "crosses": 3,
        "date": "2026-05-17",
        "goals": 0,
        "interceptions": 1,
        "minutes": 90,
        "shots": 1,
        "shots_on_target": 0,
        "tackles_won": 1
      }
    ]
  },
  dorgu: {
    "fbrefId": "e6536124",
    "matchCount": 26,
    "minutes": 1449,
    "seasonOutputPer90": 2.2453,
    "recentOutputPer90": 3.9665,
    "formTrend": 1.0,
    "recentWindow": 5,
    "last5": [
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-01-25",
        "goals": 1,
        "interceptions": 0,
        "minutes": 80,
        "shots": 2,
        "shots_on_target": 1,
        "tackles_won": 2
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-05-03",
        "goals": 0,
        "interceptions": 0,
        "minutes": 16,
        "shots": 1,
        "shots_on_target": 0,
        "tackles_won": 0
      },
      {
        "assists": 0,
        "crosses": 2,
        "date": "2026-05-09",
        "goals": 0,
        "interceptions": 0,
        "minutes": 26,
        "shots": 0,
        "shots_on_target": 0,
        "tackles_won": 0
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-05-17",
        "goals": 0,
        "interceptions": 1,
        "minutes": 11,
        "shots": 1,
        "shots_on_target": 1,
        "tackles_won": 0
      },
      {
        "assists": 1,
        "crosses": 1,
        "date": "2026-05-24",
        "goals": 1,
        "interceptions": 1,
        "minutes": 61,
        "shots": 3,
        "shots_on_target": 3,
        "tackles_won": 0
      }
    ]
  },
  gabriel: {
    "fbrefId": "67ac5bb8",
    "matchCount": 32,
    "minutes": 2751,
    "seasonOutputPer90": 0.8915,
    "recentOutputPer90": 0.7111,
    "formTrend": -0.303,
    "recentWindow": 5,
    "last5": [
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-04-25",
        "goals": 0,
        "interceptions": 1,
        "minutes": 90,
        "shots": 0,
        "shots_on_target": 0,
        "tackles_won": 1
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-05-02",
        "goals": 0,
        "interceptions": 2,
        "minutes": 90,
        "shots": 3,
        "shots_on_target": 1,
        "tackles_won": 1
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-05-10",
        "goals": 0,
        "interceptions": 1,
        "minutes": 90,
        "shots": 2,
        "shots_on_target": 1,
        "tackles_won": 0
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-05-18",
        "goals": 0,
        "interceptions": 0,
        "minutes": 90,
        "shots": 1,
        "shots_on_target": 0,
        "tackles_won": 0
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-05-24",
        "goals": 0,
        "interceptions": 0,
        "minutes": 45,
        "shots": 0,
        "shots_on_target": 0,
        "tackles_won": 0
      }
    ]
  },
  gyokeres: {
    "fbrefId": "4d5a9185",
    "matchCount": 36,
    "minutes": 2224,
    "seasonOutputPer90": 1.6814,
    "recentOutputPer90": 2.7076,
    "formTrend": 1.0,
    "recentWindow": 5,
    "last5": [
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-04-25",
        "goals": 0,
        "interceptions": 0,
        "minutes": 57,
        "shots": 1,
        "shots_on_target": 0,
        "tackles_won": 0
      },
      {
        "assists": 1,
        "crosses": 0,
        "date": "2026-05-02",
        "goals": 2,
        "interceptions": 0,
        "minutes": 63,
        "shots": 4,
        "shots_on_target": 4,
        "tackles_won": 0
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-05-10",
        "goals": 0,
        "interceptions": 0,
        "minutes": 90,
        "shots": 2,
        "shots_on_target": 0,
        "tackles_won": 0
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-05-18",
        "goals": 0,
        "interceptions": 0,
        "minutes": 18,
        "shots": 0,
        "shots_on_target": 0,
        "tackles_won": 0
      },
      {
        "assists": 0,
        "crosses": 1,
        "date": "2026-05-24",
        "goals": 0,
        "interceptions": 0,
        "minutes": 8,
        "shots": 1,
        "shots_on_target": 0,
        "tackles_won": 0
      }
    ]
  },
  mazraoui: {
    "fbrefId": "b74277a0",
    "matchCount": 20,
    "minutes": 985,
    "seasonOutputPer90": 0.7812,
    "recentOutputPer90": 0.797,
    "formTrend": 0.029,
    "recentWindow": 5,
    "last5": [
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-04-13",
        "goals": 0,
        "interceptions": 2,
        "minutes": 69,
        "shots": 1,
        "shots_on_target": 0,
        "tackles_won": 2
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-04-18",
        "goals": 0,
        "interceptions": 0,
        "minutes": 90,
        "shots": 0,
        "shots_on_target": 0,
        "tackles_won": 1
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-04-27",
        "goals": 0,
        "interceptions": 1,
        "minutes": 45,
        "shots": 0,
        "shots_on_target": 0,
        "tackles_won": 1
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-05-09",
        "goals": 0,
        "interceptions": 1,
        "minutes": 90,
        "shots": 0,
        "shots_on_target": 0,
        "tackles_won": 3
      },
      {
        "assists": 0,
        "crosses": 1,
        "date": "2026-05-24",
        "goals": 0,
        "interceptions": 1,
        "minutes": 73,
        "shots": 0,
        "shots_on_target": 0,
        "tackles_won": 0
      }
    ]
  },
  mbeumo: {
    "fbrefId": "6afaebf2",
    "matchCount": 33,
    "minutes": 2609,
    "seasonOutputPer90": 2.0301,
    "recentOutputPer90": 2.1429,
    "formTrend": 0.097,
    "recentWindow": 5,
    "last5": [
      {
        "assists": 0,
        "crosses": 4,
        "date": "2026-04-27",
        "goals": 0,
        "interceptions": 0,
        "minutes": 73,
        "shots": 0,
        "shots_on_target": 0,
        "tackles_won": 0
      },
      {
        "assists": 0,
        "crosses": 6,
        "date": "2026-05-03",
        "goals": 0,
        "interceptions": 1,
        "minutes": 74,
        "shots": 4,
        "shots_on_target": 0,
        "tackles_won": 1
      },
      {
        "assists": 0,
        "crosses": 1,
        "date": "2026-05-09",
        "goals": 0,
        "interceptions": 0,
        "minutes": 16,
        "shots": 1,
        "shots_on_target": 0,
        "tackles_won": 0
      },
      {
        "assists": 0,
        "crosses": 2,
        "date": "2026-05-17",
        "goals": 1,
        "interceptions": 0,
        "minutes": 79,
        "shots": 6,
        "shots_on_target": 1,
        "tackles_won": 0
      },
      {
        "assists": 0,
        "crosses": 1,
        "date": "2026-05-24",
        "goals": 1,
        "interceptions": 0,
        "minutes": 73,
        "shots": 1,
        "shots_on_target": 1,
        "tackles_won": 0
      }
    ]
  },
  yoro: {
    "fbrefId": "6763f716",
    "matchCount": 32,
    "minutes": 1740,
    "seasonOutputPer90": 0.8069,
    "recentOutputPer90": 1.4023,
    "formTrend": 1.0,
    "recentWindow": 5,
    "last5": [
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-03-20",
        "goals": 0,
        "interceptions": 2,
        "minutes": 90,
        "shots": 1,
        "shots_on_target": 0,
        "tackles_won": 1
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-04-13",
        "goals": 0,
        "interceptions": 5,
        "minutes": 90,
        "shots": 2,
        "shots_on_target": 1,
        "tackles_won": 0
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-04-27",
        "goals": 0,
        "interceptions": 0,
        "minutes": 17,
        "shots": 0,
        "shots_on_target": 0,
        "tackles_won": 0
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-05-03",
        "goals": 0,
        "interceptions": 0,
        "minutes": 1,
        "shots": 0,
        "shots_on_target": 0,
        "tackles_won": 0
      },
      {
        "assists": 0,
        "crosses": 0,
        "date": "2026-05-24",
        "goals": 0,
        "interceptions": 1,
        "minutes": 17,
        "shots": 0,
        "shots_on_target": 0,
        "tackles_won": 1
      }
    ]
  },
};

export function matchOutput(r: LabMatchRow): number {
  return (
    r.goals * 1.5 +
    r.assists * 1.2 +
    r.shots_on_target * 0.4 +
    r.shots * 0.15 +
    r.tackles_won * 0.25 +
    r.interceptions * 0.25 +
    r.crosses * 0.1
  );
}

export function outputPer90(rows: LabMatchRow[]): number {
  const mins = rows.reduce((s, r) => s + r.minutes, 0);
  if (mins <= 0) return 0;
  return (rows.reduce((s, r) => s + matchOutput(r), 0) / mins) * 90;
}

/** Recompute form from an arbitrary match list (golden check purity). */
export function computeFormTrend(
  matches: LabMatchRow[],
  recentWindow = 5
): {
  formTrend: number;
  seasonOutputPer90: number;
  recentOutputPer90: number;
} {
  const sorted = [...matches].sort((a, b) => a.date.localeCompare(b.date));
  const season = outputPer90(sorted);
  const recentRows =
    sorted.length >= recentWindow ? sorted.slice(-recentWindow) : sorted;
  const recent = outputPer90(recentRows);
  const denom = Math.max(0.35, season * 0.5 + 0.15);
  const formTrend = Math.max(-1, Math.min(1, (recent - season) / denom));
  return {
    formTrend,
    seasonOutputPer90: season,
    recentOutputPer90: recent,
  };
}

export function formTrendFor(playerId: string): number {
  return LAB_FORM[playerId]?.formTrend ?? 0;
}
