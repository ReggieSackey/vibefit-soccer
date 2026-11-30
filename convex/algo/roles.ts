import type { TendencyAxis } from "../lib/canonicalStats";
import type { ClubStyle, RoleId, RoleTemplate } from "./types";

/** Base role job descriptions — club style reshapes weights at score time. */
export const ROLE_TEMPLATES: Record<string, RoleTemplate> = {
  rwb: {
    id: "rwb",
    position: "RWB",
    label: "Right wingback",
    naturalPositions: ["RB", "RWB", "FB", "WB"],
    demands: {
      progression: 0.22,
      width: 0.18,
      pressing: 0.2,
      defending: 0.18,
      creation: 0.1,
      dueling: 0.07,
      aerial: 0.05,
    },
    criticalAxes: ["pressing", "progression"],
    defaultX: 0.55,
    defaultY: 0.88,
  },
  lwb: {
    id: "lwb",
    position: "LWB",
    label: "Left wingback",
    naturalPositions: ["LB", "LWB", "FB", "WB"],
    demands: {
      progression: 0.22,
      width: 0.18,
      pressing: 0.2,
      defending: 0.18,
      creation: 0.1,
      dueling: 0.07,
      aerial: 0.05,
    },
    criticalAxes: ["pressing", "progression"],
    defaultX: 0.55,
    defaultY: 0.12,
  },
  rb: {
    id: "rb",
    position: "RB",
    label: "Right back",
    naturalPositions: ["RB", "RWB", "FB"],
    demands: {
      defending: 0.28,
      progression: 0.18,
      width: 0.16,
      pressing: 0.14,
      possession: 0.12,
      dueling: 0.07,
      aerial: 0.05,
    },
    criticalAxes: ["defending"],
    defaultX: 0.35,
    defaultY: 0.85,
  },
  lb: {
    id: "lb",
    position: "LB",
    label: "Left back",
    naturalPositions: ["LB", "LWB", "FB"],
    demands: {
      defending: 0.28,
      progression: 0.18,
      width: 0.16,
      pressing: 0.14,
      possession: 0.12,
      dueling: 0.07,
      aerial: 0.05,
    },
    criticalAxes: ["defending"],
    defaultX: 0.35,
    defaultY: 0.15,
  },
  cb: {
    id: "cb",
    position: "CB",
    label: "Center back",
    naturalPositions: ["CB"],
    demands: {
      defending: 0.5,
      aerial: 0.15,
      dueling: 0.15,
      possession: 0.08,
      progression: 0.08,
      pressing: 0.04,
    },
    criticalAxes: ["defending"],
    defaultX: 0.25,
    defaultY: 0.5,
  },
  dm: {
    id: "dm",
    position: "DM",
    label: "Defensive midfielder",
    naturalPositions: ["DM", "CM", "MF"],
    demands: {
      defending: 0.28,
      possession: 0.22,
      progression: 0.18,
      pressing: 0.14,
      dueling: 0.1,
      creation: 0.08,
    },
    criticalAxes: ["defending", "possession"],
    defaultX: 0.4,
    defaultY: 0.5,
  },
  cm: {
    id: "cm",
    position: "CM",
    label: "Central midfielder",
    naturalPositions: ["CM", "MF", "DM", "AM"],
    demands: {
      progression: 0.22,
      possession: 0.2,
      creation: 0.18,
      pressing: 0.14,
      defending: 0.14,
      dueling: 0.12,
    },
    criticalAxes: ["progression"],
    defaultX: 0.5,
    defaultY: 0.5,
  },
  am: {
    id: "am",
    position: "AM",
    label: "Attacking midfielder",
    naturalPositions: ["AM", "CM", "FW"],
    demands: {
      creation: 0.3,
      finishing: 0.18,
      progression: 0.18,
      pressing: 0.12,
      possession: 0.12,
      dueling: 0.1,
    },
    criticalAxes: ["creation"],
    defaultX: 0.68,
    defaultY: 0.5,
  },
  rw: {
    id: "rw",
    position: "RW",
    label: "Right winger",
    naturalPositions: ["RW", "AM", "FW", "WF"],
    demands: {
      creation: 0.22,
      width: 0.2,
      finishing: 0.18,
      progression: 0.16,
      pressing: 0.14,
      dueling: 0.1,
    },
    criticalAxes: ["creation", "progression"],
    defaultX: 0.72,
    defaultY: 0.85,
  },
  lw: {
    id: "lw",
    position: "LW",
    label: "Left winger",
    naturalPositions: ["LW", "AM", "FW", "WF"],
    demands: {
      creation: 0.22,
      width: 0.2,
      finishing: 0.18,
      progression: 0.16,
      pressing: 0.14,
      dueling: 0.1,
    },
    criticalAxes: ["creation", "progression"],
    defaultX: 0.72,
    defaultY: 0.15,
  },
  st: {
    id: "st",
    position: "ST",
    label: "Center forward",
    naturalPositions: ["ST", "CF"],
    demands: {
      finishing: 0.45,
      creation: 0.12,
      dueling: 0.1,
      pressing: 0.1,
      aerial: 0.1,
      progression: 0.08,
      possession: 0.05,
    },
    criticalAxes: ["finishing"],
    defaultX: 0.85,
    defaultY: 0.5,
  },
  gk: {
    id: "gk",
    position: "GK",
    label: "Goalkeeper",
    naturalPositions: ["GK"],
    demands: {
      defending: 0.4,
      possession: 0.3,
      progression: 0.2,
      aerial: 0.1,
    },
    criticalAxes: ["defending"],
    defaultX: 0.08,
    defaultY: 0.5,
  },
};

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

/** Club style reshapes each role's job description. */
export function reshapeDemands(
  base: Partial<Record<TendencyAxis, number>>,
  style: ClubStyle,
  roleId: RoleId
): Record<string, number> {
  const d: Record<string, number> = { ...base };
  const pressShift = (style.press - 0.5) * 0.5;
  const widthShift = (style.width - 0.5) * 0.5;

  if (["st", "rwb", "lwb", "rw", "lw", "am"].includes(roleId)) {
    d.pressing = clamp01((d.pressing ?? 0) + pressShift);
  }
  if (roleId === "st") {
    d.aerial = clamp01((d.aerial ?? 0.05) + widthShift);
    d.pressing = clamp01((d.pressing ?? 0) - widthShift * 0.6);
  }
  if (["rwb", "lwb", "rw", "lw", "rb", "lb"].includes(roleId)) {
    d.width = clamp01((d.width ?? 0) + widthShift);
  }
  if (roleId === "cb" && style.width >= 0.65) {
    d.aerial = clamp01((d.aerial ?? 0.1) + 0.1);
  }

  const sum = Object.values(d).reduce((a, b) => a + b, 0) || 1;
  for (const k of Object.keys(d)) d[k] = d[k] / sum;
  return d;
}

export function criticalAxesFor(
  roleId: RoleId,
  style: ClubStyle,
  base: TendencyAxis[]
): TendencyAxis[] {
  const axes = [...base];
  if (roleId === "st" && style.width >= 0.65 && !axes.includes("aerial")) {
    axes.push("aerial");
  }
  if (
    ["rwb", "lwb", "rw", "lw"].includes(roleId) &&
    style.press >= 0.7 &&
    !axes.includes("pressing")
  ) {
    axes.push("pressing");
  }
  return axes;
}

export function styleFromRecord(style: Record<string, number>): ClubStyle {
  return {
    press: style.press ?? 0.5,
    directness: style.directness ?? 0.5,
    width: style.width ?? 0.5,
    restDefenseRisk: style.restDefenseRisk ?? 0.5,
  };
}

function metaFromIds(ids: string[]) {
  return ids.map((id, i) => {
    const t = ROLE_TEMPLATES[id];
    return {
      id: `${t.id}_${i}`,
      position: t.position,
      label: t.label,
      defaultX: t.defaultX,
      defaultY: t.defaultY,
      templateId: t.id as RoleId,
    };
  });
}

/** Role slots from observed formation — not coach-name priors. */
export function defaultRoleMeta(formation = "4-3-3") {
  const f = formation.trim();
  if (/^4-2-3-1/.test(f)) {
    return metaFromIds([
      "gk",
      "rb",
      "cb",
      "cb",
      "lb",
      "dm",
      "dm",
      "am",
      "rw",
      "lw",
      "st",
    ]);
  }
  if (/^4-3-3/.test(f)) {
    return metaFromIds([
      "gk",
      "rb",
      "cb",
      "cb",
      "lb",
      "dm",
      "cm",
      "cm",
      "rw",
      "lw",
      "st",
    ]);
  }
  if (/^4-4-2/.test(f)) {
    return metaFromIds([
      "gk",
      "rb",
      "cb",
      "cb",
      "lb",
      "cm",
      "cm",
      "rw",
      "lw",
      "st",
      "st",
    ]);
  }
  if (f.startsWith("4-")) {
    return metaFromIds([
      "gk",
      "rb",
      "cb",
      "cb",
      "lb",
      "dm",
      "cm",
      "am",
      "rw",
      "lw",
      "st",
    ]);
  }
  // 3-4-3 / 3-5-2 / wingback shapes
  return metaFromIds([
    "gk",
    "cb",
    "cb",
    "cb",
    "rwb",
    "lwb",
    "cm",
    "cm",
    "rw",
    "lw",
    "st",
  ]);
}
