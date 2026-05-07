/**
 * Orchestrates session block generation from target load, discipline, setup, specificity.
 */

import { filterExercisesForSetup } from "./constraints.js";

export function pickSessionExercises({
  disciplineId,
  setup,
  exerciseLibrary,
  targetLoad,
  specificityWeight,
  recoveryRules,
  tsb
}) {
  const pool = filterExercisesForSetup(
    exerciseLibrary.filter((e) => e.discipline_id === disciplineId),
    setup
  );
  if (!pool.length) {
    return { blocks: [], allocatedLoad: 0, message: "No exercises match this setup." };
  }

  let intensityScale = 1;
  if (typeof tsb === "number") {
    if (tsb <= recoveryRules.tsb_deload_threshold) intensityScale *= 0.75;
    else if (tsb <= recoveryRules.tsb_cap_intensity_threshold) intensityScale *= 0.88;
  }

  const adjustedTarget = targetLoad * specificityWeight * intensityScale;
  const sorted = [...pool].sort(
    (a, b) => b.estimated_load_units - a.estimated_load_units
  );
  const blocks = [];
  let sum = 0;
  for (const ex of sorted) {
    if (sum + ex.estimated_load_units <= adjustedTarget * 1.15) {
      blocks.push({
        exercise_id: ex.id,
        name: ex.name,
        primary_engine_id: ex.primary_engine_id,
        discipline_id: ex.discipline_id,
        planned_load_units: ex.estimated_load_units
      });
      sum += ex.estimated_load_units;
    }
    if (sum >= adjustedTarget * 0.85) break;
  }
  if (!blocks.length) {
    const first = sorted[0];
    blocks.push({
      exercise_id: first.id,
      name: first.name,
      primary_engine_id: first.primary_engine_id,
      discipline_id: first.discipline_id,
      planned_load_units: first.estimated_load_units
    });
    sum = first.estimated_load_units;
  }
  return {
    blocks,
    allocatedLoad: sum,
    adjustedTarget,
    intensityScale,
    message: null
  };
}
