import { query } from "../_generated/server";
import { LAB_PLAYERS, LAB_SYSTEM, LAB_SYSTEM_CROSS, toPer90 } from "../lab/fixtures";
import { LAB_FORM } from "../lab/form";
import { normalizeToCanonicalPer90 } from "../lib/canonicalStats";
import { calculateFit } from "./fit";
import { computeTendencies } from "./tendencies";
import { computeAbility } from "./ability";
import type { RoleId } from "./types";

/**
 * Production algo smoke test using the lab kit (no warehouse required).
 * Confirms ported math still passes the product golden cases.
 */
export const run = query({
  args: {},
  handler: async () => {
    const cohort = LAB_PLAYERS.map((p) => {
      const lab = toPer90(p);
      // Map lab keys → canonical via alias table
      return normalizeToCanonicalPer90(lab, p.minutes);
    });

    const models = LAB_PLAYERS.map((player, i) => {
      const per90 = cohort[i];
      const tendencies = computeTendencies(per90, cohort);
      const ability = computeAbility(per90, cohort);
      return {
        player,
        per90,
        tendencies,
        ability,
        formTrend: LAB_FORM[player.id]?.formTrend ?? player.formTrend,
      };
    });
    const byId = Object.fromEntries(models.map((m) => [m.player.id, m]));

    const fit = (
      id: string,
      roleId: RoleId,
      system: typeof LAB_SYSTEM = LAB_SYSTEM
    ) => {
      const m = byId[id];
      return calculateFit({
        tendencies: m.tendencies,
        per90: m.per90,
        cohort,
        player: {
          positions: m.player.listedPositions,
          foot: m.player.foot,
          heightCm: m.player.heightCm,
          formTrend: m.formTrend,
          minutes: m.player.minutes,
        },
        roleId,
        style: system.style,
        ability: m.ability,
      });
    };

    const amadRwb = fit("amad", "rwb");
    const gyokeresRwb = fit("gyokeres", "rwb");
    const gyokeresSt = fit("gyokeres", "st");
    const amadSt = fit("amad", "st");
    const gabrielCb = fit("gabriel", "cb");
    const mazraouiCb = fit("mazraoui", "cb");
    const amadStPress = fit("amad", "st", LAB_SYSTEM);
    const amadStCross = fit("amad", "st", LAB_SYSTEM_CROSS);
    const gyokeresStCross = fit("gyokeres", "st", LAB_SYSTEM_CROSS);
    const gyokeresStPress = fit("gyokeres", "st", LAB_SYSTEM);
    const gapPress = gyokeresStPress.fit - amadStPress.fit;
    const gapCross = gyokeresStCross.fit - amadStCross.fit;

    const checks = [
      {
        id: "amad_beats_st_at_rwb",
        pass: amadRwb.fit > gyokeresRwb.fit,
        detail: `${amadRwb.fit} > ${gyokeresRwb.fit}`,
      },
      {
        id: "gyokeres_beats_amad_at_st",
        pass: gyokeresSt.fit > amadSt.fit,
        detail: `${gyokeresSt.fit} > ${amadSt.fit}`,
      },
      {
        id: "gabriel_beats_fb_at_cb",
        pass: gabrielCb.fit > mazraouiCb.fit,
        detail: `${gabrielCb.fit} > ${mazraouiCb.fit}`,
      },
      {
        id: "presser_prefers_press_club",
        pass: amadStPress.fit > amadStCross.fit,
        detail: `${amadStPress.fit} > ${amadStCross.fit}`,
      },
      {
        id: "crossing_widens_target_edge",
        pass: gapCross > gapPress,
        detail: `cross ${gapCross.toFixed(3)} > press ${gapPress.toFixed(3)}`,
      },
      {
        id: "real_form_on_gyokeres",
        pass: (LAB_FORM.gyokeres?.formTrend ?? 0) > 0.5,
        detail: `form ${LAB_FORM.gyokeres?.formTrend}`,
      },
    ];

    const gyokFlat = calculateFit({
      tendencies: byId.gyokeres.tendencies,
      per90: byId.gyokeres.per90,
      cohort,
      player: {
        positions: byId.gyokeres.player.listedPositions,
        foot: byId.gyokeres.player.foot,
        heightCm: byId.gyokeres.player.heightCm,
        formTrend: 0,
        minutes: byId.gyokeres.player.minutes,
      },
      roleId: "st",
      style: LAB_SYSTEM.style,
      ability: byId.gyokeres.ability,
    });
    checks.push({
      id: "hot_form_lifts_gyokeres_placement",
      pass: gyokeresSt.placementScore > gyokFlat.placementScore,
      detail: `${gyokeresSt.placementScore} > ${gyokFlat.placementScore}`,
    });

    return {
      golden: {
        checks,
        passed: checks.filter((c) => c.pass).length,
        total: checks.length,
      },
      sample: { amadRwb, gyokeresSt, gabrielCb },
    };
  },
});
