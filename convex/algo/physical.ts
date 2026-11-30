import { clamp01 } from "./stats";
import type { ClubStyle, PlayerIdentity, RoleId, Tendencies } from "./types";

export function footFactor(
  foot: PlayerIdentity["foot"],
  roleId: RoleId
): number {
  if (roleId === "rwb" || roleId === "rb" || roleId === "rw") {
    if (foot === "R" || foot === "B") return 1;
    return 0.82;
  }
  if (roleId === "lwb" || roleId === "lb" || roleId === "lw") {
    if (foot === "L" || foot === "B") return 1;
    return 0.82;
  }
  return 1;
}

export function physicalFactor(
  player: PlayerIdentity,
  tendencies: Tendencies,
  roleId: RoleId,
  style: ClubStyle
): number {
  let f = footFactor(player.foot, roleId);
  const height = player.heightCm ?? 180;

  if (roleId === "st" && style.width >= 0.65) {
    const tall = height >= 185;
    const short = height < 175;
    const aerialOk = tendencies.aerial >= 0.55;
    if (tall && aerialOk) f = Math.min(1, f * 1.08);
    else if (short && tendencies.aerial < 0.4) f *= 0.82;
    else if (short) f *= 0.9;
  }

  if (roleId === "cb" && height >= 188 && tendencies.aerial >= 0.5) {
    f = Math.min(1, f * 1.05);
  }

  return clamp01(f);
}

export function parseHeightCm(height?: string | null): number | undefined {
  if (!height) return undefined;
  const m = String(height).match(/(\d+)\s*cm/i);
  if (m) return Number(m[1]);
  const n = Number(height);
  return Number.isFinite(n) && n > 100 ? n : undefined;
}
