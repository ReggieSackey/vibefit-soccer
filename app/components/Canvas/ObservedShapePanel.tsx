"use client";

import { useMemo } from "react";
import { percentToSvg } from "@/app/lib/formations";
import { FormationPitch } from "./FormationPitch";
import { ZoomablePitch } from "./ZoomablePitch";
import { Badge } from "../UI/Badge";

/** Mirrors `observedShape` on the `teamSeasonStyles` table. */
export interface ObservedSlot {
  id: string;
  role: string;
  code: string;
  label: string;
  /** 0 = own goal, 1 = opponent goal (metres along the pitch, normalised). */
  x: number;
  /** 0 = left touchline, 1 = right touchline. */
  y: number;
  player?: string;
  playerId?: string;
  starts?: number;
  /** Share of the team's passes that go through this slot (0-1). */
  involvement: number;
}

export interface ObservedLink {
  from: string;
  to: string;
  share: number;
}

export interface ObservedShape {
  shape: string[];
  formation: string;
  confidence: number;
  games: number;
  gamesTotal: number;
  slots: ObservedSlot[];
  links: ObservedLink[];
}

const FAMILY_STYLES: Record<string, { fill: string; stroke: string }> = {
  GK: { fill: "#fbbf24", stroke: "#fbbf24" },
  DEF: { fill: "#0066ff", stroke: "#3b82f6" },
  MID: { fill: "#7c3aed", stroke: "#a78bfa" },
  ATT: { fill: "#00d9ff", stroke: "#00d9ff" },
};

const ROLE_FAMILY: Record<string, string> = {
  gk: "GK",
  cb: "DEF",
  lb: "DEF",
  rb: "DEF",
  lwb: "DEF",
  rwb: "DEF",
  dm: "MID",
  cm: "MID",
  am: "MID",
  lw: "ATT",
  rw: "ATT",
  st: "ATT",
};

/**
 * Stored shape coordinates are (x = up the pitch, y = across the pitch).
 * The page's pitch is vertical and wants (x = across, y = up, 0 at the top),
 * with the goalkeeper at the bottom — so swap the axes and flip the length.
 */
export function shapeToPitch(x: number, y: number): { x: number; y: number } {
  return { x: y, y: 1 - x };
}

/**
 * The observed shape as the `Formation` the interactive canvas consumes.
 *
 * The canvas iterates `positions` ({ roleId, label, x, y }), so presenting the
 * real slots in that shape lets the existing drag-and-drop pitch run on the
 * actual formation with no changes. `roleId` is the slot id (e.g. "dc-l"),
 * which `fit:evaluateLineup` resolves to an engine role via the system.
 */
export function shapeToFormation(shape: ObservedShape): {
  id: string;
  name: string;
  shape: string;
  positions: Array<{ roleId: string; label: string; x: number; y: number }>;
} {
  return {
    id: `observed:${shape.formation}`,
    name: `${shape.formation} (observed)`,
    shape: shape.formation,
    positions: shape.slots.map((slot) => ({
      roleId: slot.id,
      label: slot.code,
      ...shapeToPitch(slot.x, slot.y),
    })),
  };
}

export function ObservedShapePanel({ shape }: { shape: ObservedShape }) {
  // Pitch positions for each slot, keyed by slot id.
  const points = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    for (const slot of shape.slots) map.set(slot.id, shapeToPitch(slot.x, slot.y));
    return map;
  }, [shape.slots]);

  const maxInvolvement = Math.max(...shape.slots.map((s) => s.involvement), 0);

  return (
    <div className="flex h-full min-h-0 gap-3">
      {/* Pitch. It is tall (2:3) and the panel is wide, so let it take the
          full height and give the spare width to the side column. */}
      <div className="relative flex-1 min-w-0 flex items-center justify-center">
        <ZoomablePitch initialZoom={1}>
          <FormationPitch>
            {/* Passing links, drawn underneath the players */}
            <g>
              {shape.links.map((link) => {
                const from = points.get(link.from);
                const to = points.get(link.to);
                if (!from || !to) return null;
                const a = percentToSvg(from.x, from.y);
                const b = percentToSvg(to.x, to.y);
                return (
                  <line
                    key={`${link.from}-${link.to}`}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="#ffffff"
                    strokeOpacity={0.12 + link.share * 0.5}
                    strokeWidth={1 + link.share * 14}
                    strokeLinecap="round"
                  />
                );
              })}
            </g>

            {/* Players */}
            {shape.slots.map((slot) => {
              const p = points.get(slot.id)!;
              const { x, y } = percentToSvg(p.x, p.y);
              const family = FAMILY_STYLES[ROLE_FAMILY[slot.role] ?? "MID"];
              const isKeeper = slot.role === "gk";
              const load = maxInvolvement > 0 ? slot.involvement / maxInvolvement : 0;

              return (
                <g key={slot.id} data-slot-id={slot.id}>
                  {/* Involvement halo: bigger share of passing = larger ring */}
                  <circle
                    cx={x}
                    cy={y}
                    r={30 + load * 16}
                    fill={family.fill}
                    fillOpacity={0.06 + load * 0.12}
                    stroke="none"
                  />
                  <circle
                    cx={x}
                    cy={y}
                    r={isKeeper ? 26 : 30}
                    fill={family.fill}
                    fillOpacity={0.35}
                    stroke={family.stroke}
                    strokeWidth={2}
                  />
                  <text
                    x={x}
                    y={y + 6}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize={16}
                    fontWeight={800}
                    className="pointer-events-none select-none"
                    style={{
                      fontFamily:
                        'var(--font-inter), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
                    }}
                  >
                    {slot.label}
                  </text>
                  {/* Player name */}
                  <text
                    x={x}
                    y={y - (isKeeper ? 36 : 41)}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize={19}
                    fontWeight={700}
                    className="pointer-events-none select-none"
                    style={{
                      fontFamily:
                        'var(--font-inter), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
                      paintOrder: "stroke",
                      stroke: "rgba(0, 0, 0, 0.95)",
                      strokeWidth: "4px",
                      strokeLinejoin: "round",
                    }}
                  >
                    {slot.player ? slot.player.split(" ").pop() : slot.code}
                  </text>
                </g>
              );
            })}
          </FormationPitch>
        </ZoomablePitch>
      </div>

      {/* Side column: legend + one row per slot, in the space beside the pitch */}
      <div className="flex w-64 flex-shrink-0 flex-col gap-3 overflow-y-auto border-l border-[#00d9ff]/20 pl-3">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#666666] tech-text">
            Lines
          </span>
          <div className="mt-1.5 flex flex-col gap-1 text-[11px] text-[#b3b3b3]">
            <div className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: "#fbbf24" }} />
              Goalkeeper
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: "#0066ff" }} />
              Defence
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: "#7c3aed" }} />
              Midfield
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: "#00d9ff" }} />
              Attack
            </div>
            <p className="mt-1 border-t border-white/10 pt-1 text-[#666666]">
              Ring size = share of the team&apos;s passing
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-xs font-bold uppercase tracking-wider text-[#666666] tech-text">
            Slots
          </span>
          {shape.slots.map((slot) => {
            const pct = maxInvolvement > 0 ? slot.involvement / maxInvolvement : 0;
            const family = FAMILY_STYLES[ROLE_FAMILY[slot.role] ?? "MID"];
            return (
              <div
                key={slot.id}
                className="flex items-center gap-2 rounded-sm border border-white/10 bg-white/5 px-2 py-1"
                title={`${slot.code} (${slot.label})${slot.player ? ` — ${slot.player}` : ""}${
                  slot.starts ? ` — started ${slot.starts}` : ""
                }`}
              >
                <span
                  className="w-10 flex-shrink-0 text-[11px] font-bold tech-text"
                  style={{ color: family.stroke }}
                >
                  {slot.code}
                </span>
                <span className="min-w-0 flex-1 truncate text-[11px] text-white">
                  {slot.player ?? <span className="text-[#666666]">Unlinked</span>}
                </span>
                <div className="h-1 w-10 flex-shrink-0 rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct * 100}%`, background: family.stroke }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface ObservedShapeEmptyProps {
  seasonYear?: string;
  onBrowseClubs?: () => void;
}

/** Shown when a club has no pass-network data for the selected season. */
export function ObservedShapeEmpty({ seasonYear, onBrowseClubs }: ObservedShapeEmptyProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <Badge variant="warning" size="sm">
        No observed shape
      </Badge>
      <p className="max-w-sm text-sm text-[#b3b3b3]">
        {seasonYear
          ? `We don't have a passing network for this club in ${seasonYear} yet.`
          : "We don't have a passing network for this club yet."}
      </p>
      <p className="max-w-sm text-xs text-[#666666]">
        Observed shapes come from lineups and passing data, so clubs outside the five covered
        leagues, and promoted sides with few appearances, may not have one.
      </p>
      {onBrowseClubs && (
        <button
          onClick={onBrowseClubs}
          className="text-xs text-[#00d9ff] hover:underline"
        >
          ← Back to clubs
        </button>
      )}
    </div>
  );
}
