import { query } from "../_generated/server";
import {
  LAB_PLAYERS,
  LAB_SYSTEM,
  LAB_SYSTEM_CROSS,
  toPer90,
} from "./fixtures";
import { LAB_FORM, computeFormTrend, formTrendFor } from "./form";
import { LAB_MATCH_LOGS } from "./matchLogRows";
import { buildAllModels, calculateFit, formMultiplier } from "./math";

/**
 * Run the minimal golden checks for the lab algorithms.
 * Pure compute — does not read the broken warehouse.
 */
export const run = query({
  args: {},
  handler: async () => {
    const models = buildAllModels();
    const byId = Object.fromEntries(models.map((m) => [m.player.id, m]));
    const cohort = LAB_PLAYERS.map((p) => ({ per90: toPer90(p) }));

    const fit = (
      id: string,
      role: "rwb" | "lwb" | "st" | "cb",
      system = LAB_SYSTEM,
      formTrend?: number
    ) =>
      calculateFit(byId[id], role, {
        cohort,
        system,
        formTrend,
      });

    const rwbBoard = models
      .map((m) => calculateFit(m, "rwb", { cohort, system: LAB_SYSTEM }))
      .sort((a, b) => b.placementScore - a.placementScore);

    const stBoard = models
      .map((m) => calculateFit(m, "st", { cohort, system: LAB_SYSTEM }))
      .sort((a, b) => b.placementScore - a.placementScore);

    const cbBoard = models
      .map((m) => calculateFit(m, "cb", { cohort, system: LAB_SYSTEM }))
      .sort((a, b) => b.placementScore - a.placementScore);

    const amadRwb = fit("amad", "rwb");
    const gyokeresRwb = fit("gyokeres", "rwb");
    const mazraouiRwb = fit("mazraoui", "rwb");
    const dorguRwb = fit("dorgu", "rwb");
    const dalotRwb = fit("dalot", "rwb");
    const gabrielRwb = fit("gabriel", "rwb");
    const gyokeresSt = fit("gyokeres", "st");
    const amadSt = fit("amad", "st");
    const gabrielCb = fit("gabriel", "cb");
    const mazraouiCb = fit("mazraoui", "cb");

    // Style contrast: same players, pressing vs crossing club
    const amadStPress = fit("amad", "st", LAB_SYSTEM);
    const amadStCross = fit("amad", "st", LAB_SYSTEM_CROSS);
    const gyokeresStPress = fit("gyokeres", "st", LAB_SYSTEM);
    const gyokeresStCross = fit("gyokeres", "st", LAB_SYSTEM_CROSS);

    const gapPress = gyokeresStPress.fit - amadStPress.fit;
    const gapCross = gyokeresStCross.fit - amadStCross.fit;

    // Form A/B on same player (math hook)
    const gyokHot = fit("gyokeres", "st", LAB_SYSTEM, 0.8);
    const gyokCold = fit("gyokeres", "st", LAB_SYSTEM, -0.6);

    // Real FBRef form
    const formRecompute = Object.keys(LAB_MATCH_LOGS).map((id) => {
      const recomputed = computeFormTrend(LAB_MATCH_LOGS[id]);
      const stored = LAB_FORM[id].formTrend;
      const ok = Math.abs(recomputed.formTrend - stored) < 0.02;
      return { id, stored, recomputed: round(recomputed.formTrend), ok };
    });
    const gyokReal = fit("gyokeres", "st", LAB_SYSTEM); // uses real form +1.0
    const gyokFlat = fit("gyokeres", "st", LAB_SYSTEM, 0);
    const dalotReal = fit("dalot", "rwb", LAB_SYSTEM); // real form -0.587

    const checks = [
      {
        id: "amad_beats_pure_st_at_rwb",
        pass: amadRwb.fit > gyokeresRwb.fit,
        detail: `Amad RWB fit ${amadRwb.fit} vs Gyökeres ${gyokeresRwb.fit}`,
      },
      {
        id: "natural_or_amad_not_last_at_rwb",
        pass:
          rwbBoard.findIndex((r) => r.playerId === "amad") <
          rwbBoard.length - 2,
        detail: `Amad RWB rank ${rwbBoard.findIndex((r) => r.playerId === "amad") + 1}/${rwbBoard.length}`,
      },
      {
        id: "gyokeres_beats_amad_at_st",
        pass: gyokeresSt.fit > amadSt.fit,
        detail: `Gyökeres ST fit ${gyokeresSt.fit} vs Amad ${amadSt.fit}`,
      },
      {
        id: "gabriel_weak_at_rwb",
        pass: gabrielRwb.fit < amadRwb.fit && gabrielRwb.fit < dorguRwb.fit,
        detail: `Gabriel RWB fit ${gabrielRwb.fit} (Amad ${amadRwb.fit}, Dorgu ${dorguRwb.fit})`,
      },
      {
        id: "wb_types_competitive_at_rwb",
        pass:
          Math.max(mazraouiRwb.fit, dorguRwb.fit, dalotRwb.fit) >=
          amadRwb.fit * 0.85,
        detail: `Best natural WB fit ${Math.max(mazraouiRwb.fit, dorguRwb.fit, dalotRwb.fit).toFixed(3)}; Amad ${amadRwb.fit}`,
      },
      {
        id: "gabriel_beats_fb_at_cb",
        pass: gabrielCb.fit > mazraouiCb.fit,
        detail: `Gabriel CB fit ${gabrielCb.fit} vs Mazraoui ${mazraouiCb.fit}`,
      },
      // --- style / physical / form ---
      {
        id: "presser_prefers_pressing_club",
        pass: amadStPress.fit > amadStCross.fit,
        detail: `Amad ST press-club ${amadStPress.fit} vs cross-club ${amadStCross.fit}`,
      },
      {
        id: "crossing_club_widens_target_edge",
        pass: gapCross > gapPress,
        detail: `Gyökeres−Amad ST gap: cross ${gapCross.toFixed(3)} > press ${gapPress.toFixed(3)}`,
      },
      {
        id: "target_beats_presser_in_crossing_club",
        pass: gyokeresStCross.fit > amadStCross.fit,
        detail: `Gyökeres ST cross ${gyokeresStCross.fit} vs Amad ${amadStCross.fit}`,
      },
      {
        id: "right_foot_helps_rwb",
        pass: dalotRwb.physicalFactor > amadRwb.physicalFactor,
        detail: `Dalot RWB physical ${dalotRwb.physicalFactor} vs Amad ${amadRwb.physicalFactor}`,
      },
      {
        id: "hot_form_lifts_placement",
        pass: gyokHot.placementScore > gyokCold.placementScore,
        detail: `Gyökeres ST placement hot ${gyokHot.placementScore} vs cold ${gyokCold.placementScore}`,
      },
      {
        id: "form_recomputed_from_fbref_logs",
        pass: formRecompute.every((r) => r.ok),
        detail: formRecompute
          .map((r) => `${r.id}:${r.stored}/${r.recomputed}`)
          .join(", "),
      },
      {
        id: "real_hot_gyokeres_above_flat",
        pass: gyokReal.placementScore > gyokFlat.placementScore,
        detail: `Gyökeres real form ${formTrendFor("gyokeres")} placement ${gyokReal.placementScore} vs flat ${gyokFlat.placementScore}`,
      },
      {
        id: "real_cold_dalot_form_mult_below_1",
        pass: dalotReal.formMult < 1 && formTrendFor("dalot") < 0,
        detail: `Dalot form ${formTrendFor("dalot")} → mult ${dalotReal.formMult}`,
      },
      {
        id: "real_hot_beats_cold_form_mult",
        pass:
          formMultiplier(formTrendFor("gyokeres")) >
          formMultiplier(formTrendFor("dalot")),
        detail: `Gyökeres mult ${formMultiplier(formTrendFor("gyokeres")).toFixed(3)} > Dalot ${formMultiplier(formTrendFor("dalot")).toFixed(3)}`,
      },
    ];

    return {
      systems: {
        press: { name: LAB_SYSTEM.name, style: LAB_SYSTEM.style },
        cross: { name: LAB_SYSTEM_CROSS.name, style: LAB_SYSTEM_CROSS.style },
      },
      form: {
        source: "fbref_pl_match_logs_2025_26",
        method: "last5_output_per90_vs_season",
        byPlayer: Object.fromEntries(
          Object.entries(LAB_FORM).map(([id, f]) => [
            id,
            {
              formTrend: f.formTrend,
              seasonOutputPer90: f.seasonOutputPer90,
              recentOutputPer90: f.recentOutputPer90,
              matchCount: f.matchCount,
              formMult: round(formMultiplier(f.formTrend)),
            },
          ])
        ),
        recompute: formRecompute,
      },
      cohortSize: models.length,
      models: models.map((m) => ({
        id: m.player.id,
        name: m.player.name,
        heightCm: m.player.heightCm,
        foot: m.player.foot,
        formTrend: m.player.formTrend,
        listedPositions: m.player.listedPositions,
        minutes: m.player.minutes,
        ability: m.ability,
        confidence: m.confidence,
        tendencies: m.tendencies,
      })),
      golden: {
        checks,
        passed: checks.filter((c) => c.pass).length,
        total: checks.length,
      },
      styleContrast: {
        amadStPress,
        amadStCross,
        gyokeresStPress,
        gyokeresStCross,
        gapPress: round(gapPress),
        gapCross: round(gapCross),
      },
      spotlight: {
        amadRwb,
        gyokeresRwb,
        mazraouiRwb,
        dorguRwb,
        dalotRwb,
        gabrielRwb,
        gyokeresSt,
        amadSt,
      },
      leaderboards: {
        pressingRWB: rwbBoard,
        ST: stBoard,
        CB: cbBoard,
      },
    };
  },
});

function round(n: number) {
  return Math.round(n * 1000) / 1000;
}
