/**
 * Formation Data & Constants
 * 
 * Defines formation structures and player positioning coordinates.
 */

export interface FormationPosition {
  roleId: string;
  label: string;
  x: number; // 0-1 (percentage of pitch width)
  y: number; // 0-1 (percentage of pitch height)
}

export interface Formation {
  id: string;
  name: string;
  shape: string; // e.g., "3-4-3"
  positions: FormationPosition[];
}

/**
 * Amorim's 3-4-3 Formation
 * Coordinates are from defensive (bottom) to attacking (top)
 */
export const FORMATION_3_4_3: Formation = {
  id: "3-4-3",
  name: "3-4-3 (Amorim)",
  shape: "3-4-3",
  positions: [
    // Back 3
    { roleId: "lcb", label: "LCB", x: 0.25, y: 0.73 },
    { roleId: "cb", label: "CB", x: 0.5, y: 0.73 },
    { roleId: "rcb", label: "RCB", x: 0.75, y: 0.73 },
    
    // Midfield 4
    { roleId: "lwb", label: "LWB", x: 0.1, y: 0.53 },
    { roleId: "lcm", label: "LCM", x: 0.35, y: 0.43 },
    { roleId: "rcm", label: "RCM", x: 0.65, y: 0.43 },
    { roleId: "rwb", label: "RWB", x: 0.9, y: 0.53 },
    
    // Front 3
    { roleId: "lw", label: "LW", x: 0.2, y: 0.18 },
    { roleId: "cf", label: "CF", x: 0.5, y: 0.08 },
    { roleId: "rw", label: "RW", x: 0.8, y: 0.18 },
  ],
};

/**
 * 4-3-3 Formation
 */
export const FORMATION_4_3_3: Formation = {
  id: "4-3-3",
  name: "4-3-3 (Attacking)",
  shape: "4-3-3",
  positions: [
    // Back 4
    { roleId: "lb", label: "LB", x: 0.15, y: 0.73 },
    { roleId: "lcb", label: "LCB", x: 0.38, y: 0.73 },
    { roleId: "rcb", label: "RCB", x: 0.62, y: 0.73 },
    { roleId: "rb", label: "RB", x: 0.85, y: 0.73 },
    
    // Midfield 3
    { roleId: "cdm", label: "CDM", x: 0.5, y: 0.48 },
    { roleId: "lcm", label: "LCM", x: 0.3, y: 0.38 },
    { roleId: "rcm", label: "RCM", x: 0.7, y: 0.38 },
    
    // Front 3
    { roleId: "lw", label: "LW", x: 0.2, y: 0.13 },
    { roleId: "cf", label: "CF", x: 0.5, y: 0.08 },
    { roleId: "rw", label: "RW", x: 0.8, y: 0.13 },
  ],
};

/**
 * 4-4-2 Formation
 */
export const FORMATION_4_4_2: Formation = {
  id: "4-4-2",
  name: "4-4-2 (Classic)",
  shape: "4-4-2",
  positions: [
    // Back 4
    { roleId: "lb", label: "LB", x: 0.15, y: 0.73 },
    { roleId: "lcb", label: "LCB", x: 0.38, y: 0.73 },
    { roleId: "rcb", label: "RCB", x: 0.62, y: 0.73 },
    { roleId: "rb", label: "RB", x: 0.85, y: 0.73 },
    
    // Midfield 4
    { roleId: "lm", label: "LM", x: 0.2, y: 0.43 },
    { roleId: "lcm", label: "LCM", x: 0.4, y: 0.43 },
    { roleId: "rcm", label: "RCM", x: 0.6, y: 0.43 },
    { roleId: "rm", label: "RM", x: 0.8, y: 0.43 },
    
    // Front 2
    { roleId: "lst", label: "LST", x: 0.38, y: 0.13 },
    { roleId: "rst", label: "RST", x: 0.62, y: 0.13 },
  ],
};

/**
 * All available formations
 */
export const FORMATIONS: Record<string, Formation> = {
  "3-4-3": FORMATION_3_4_3,
  "4-3-3": FORMATION_4_3_3,
  "4-4-2": FORMATION_4_4_2,
};

/**
 * Get formation by ID
 */
export function getFormation(id: string): Formation | undefined {
  return FORMATIONS[id];
}

/**
 * Get formation by tactic
 */
export function getFormationFromTactic(tacticFormation: string): Formation {
  return FORMATIONS[tacticFormation] || FORMATION_3_4_3;
}

/**
 * Convert percentage coordinates to SVG pixel coordinates
 * For vertical pitch layout (bottom-to-top orientation)
 */
export function percentToSvg(
  percentX: number,
  percentY: number,
  pitchWidth: number = 700,
  pitchHeight: number = 1100,
  marginX: number = 50,
  marginY: number = 50
): { x: number; y: number } {
  return {
    x: marginX + percentX * pitchWidth,
    y: marginY + percentY * pitchHeight,
  };
}

