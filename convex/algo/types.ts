import type { TendencyAxis } from "../lib/canonicalStats";

export type ClubStyle = {
  press: number;
  directness: number;
  width: number;
  restDefenseRisk: number;
};

export type RoleId =
  | "rwb"
  | "lwb"
  | "st"
  | "cb"
  | "cm"
  | "dm"
  | "am"
  | "rw"
  | "lw"
  | "lb"
  | "rb"
  | "gk";

export type RoleTemplate = {
  id: RoleId;
  position: string;
  label: string;
  naturalPositions: string[];
  demands: Partial<Record<TendencyAxis, number>>;
  criticalAxes: TendencyAxis[];
  defaultX: number;
  defaultY: number;
};

export type Tendencies = Record<TendencyAxis, number>;

export type PlayerIdentity = {
  positions: string[];
  foot: "L" | "R" | "B";
  heightCm?: number;
  formTrend?: number;
  minutes?: number;
};

export type FitExplainRow = {
  key: string;
  player: number;
  demand: number;
  note: string;
};

export type FitResult = {
  roleId: RoleId;
  roleLabel: string;
  fit: number;
  ability: number;
  roleAbility: number;
  confidence: number;
  formMult: number;
  placementScore: number;
  positionPrior: number;
  criticalFactor: number;
  physicalFactor: number;
  styleFit: number;
  matches: FitExplainRow[];
  gaps: FitExplainRow[];
};
