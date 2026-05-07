/**
 * Builds Warm-up → Main → Cool-down from engine target load + specificity + setup.
 */

import { filterExercisesForSetup } from "./constraints.js";
import { daysBetweenUtc } from "./specificity.js";

function hasTag(ex, tag) {
  return (ex.movement_tags || []).includes(tag);
}

function scoreMainExercise(ex, specificityWeight, daysToGoal) {
  let score = ex.estimated_load_units || 5;
  if (hasTag(ex, "sport_specific")) {
    const proximity = Math.max(0, Math.min(1, 1 - daysToGoal / 200));
    score += 20 * specificityWeight * (0.5 + 0.5 * proximity);
  }
  if (hasTag(ex, "general_hypertrophy")) {
    score -= 5 * specificityWeight;
  }
  return score;
}

function prescribeDose(exercise, loadTier) {
  const base = exercise.dose_template || { sets: 3, reps: 10 };
  if (loadTier === "recovery") {
    return {
      sets: exercise.dose_template?.sets_recovery ?? 1,
      reps: exercise.dose_template?.reps ?? null,
      time_min: exercise.dose_template?.time_min ?? 6,
      notes: exercise.dose_template?.recovery_notes ?? "Easy quality; stop short of fatigue."
    };
  }
  if (loadTier === "high") {
    const sets = Math.max(1, Math.ceil((base.sets ?? 3) * 1.25));
    const reps = base.reps
      ? Math.max(1, Math.round(base.reps * 1.12))
      : null;
    return {
      sets,
      reps,
      time_min: base.time_min ?? null,
      notes: "Higher volume block from elevated target load."
    };
  }
  return {
    sets: base.sets ?? 3,
    reps: base.reps ?? null,
    time_min: base.time_min ?? null,
    notes: base.notes ?? ""
  };
}

function makeBlockUid() {
  return `b_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function blockFromExercise(ex, loadTier) {
  const dose = prescribeDose(ex, loadTier);
  return {
    block_uid: makeBlockUid(),
    exercise_id: ex.id,
    name: ex.name,
    primary_engine_id: ex.primary_engine_id,
    discipline_id: ex.discipline_id,
    planned_load_units: ex.estimated_load_units,
    movement_tags: ex.movement_tags || [],
    required_equipment_tags: ex.required_equipment_tags || [],
    dose
  };
}

function pickFromPool(pool, count) {
  return pool.slice(0, count);
}

/**
 * Preview adjusted target and load tier without building exercise lists.
 */
export function previewSessionLoadState({
  targetLoad,
  specificityWeight,
  tsb,
  recoveryRules,
  knowledge
}) {
  const tiers = knowledge.front_office?.target_load_tiers || {
    recovery_below: 52,
    high_above: 88
  };
  let intensityScale = 1;
  if (typeof tsb === "number") {
    if (tsb <= recoveryRules.tsb_deload_threshold) intensityScale *= 0.75;
    else if (tsb <= recoveryRules.tsb_cap_intensity_threshold)
      intensityScale *= 0.88;
  }
  const adjustedTarget = targetLoad * specificityWeight * intensityScale;
  let loadTier = "standard";
  if (adjustedTarget <= tiers.recovery_below) loadTier = "recovery";
  else if (adjustedTarget >= tiers.high_above) loadTier = "high";
  return { adjustedTarget, loadTier, intensityScale };
}

export function createWorkoutBlock(exercise, loadTier) {
  return blockFromExercise(exercise, loadTier);
}

export function buildStructuredWorkout({
  disciplineId,
  setup,
  exerciseLibrary,
  targetLoad,
  specificityWeight,
  recoveryRules,
  tsb,
  anchorYmd,
  goalYmd,
  knowledge
}) {
  const fo = knowledge.front_office || {};
  const tiers = fo.target_load_tiers || { recovery_below: 52, high_above: 88 };
  let intensityScale = 1;
  if (typeof tsb === "number") {
    if (tsb <= recoveryRules.tsb_deload_threshold) intensityScale *= 0.75;
    else if (tsb <= recoveryRules.tsb_cap_intensity_threshold) intensityScale *= 0.88;
  }

  const adjustedTarget = targetLoad * specificityWeight * intensityScale;
  let loadTier = "standard";
  if (adjustedTarget <= tiers.recovery_below) loadTier = "recovery";
  else if (adjustedTarget >= tiers.high_above) loadTier = "high";

  const daysToGoal = daysBetweenUtc(anchorYmd, goalYmd);
  const setupFiltered = filterExercisesForSetup(exerciseLibrary, setup);

  if (loadTier === "recovery") {
    const recoveryPool = setupFiltered.filter(
      (e) =>
        hasTag(e, "recovery_mobility") &&
        (e.discipline_id === disciplineId ||
          e.discipline_id === "movement_prep" ||
          !e.discipline_id)
    );
    const main = pickFromPool(recoveryPool, fo.recovery_exercise_cap ?? 6).map(
      (ex) => blockFromExercise(ex, "recovery")
    );
    return {
      session_mode: "recovery_mobility",
      load_tier: loadTier,
      warmup: [],
      main,
      cooldown: [],
      allocatedLoad: main.reduce((s, b) => s + b.planned_load_units, 0),
      adjustedTarget,
      intensityScale,
      message: main.length
        ? null
        : "No recovery movements in library for this setup. Expand data/knowledge.json.",
      meta: { daysToGoal, specificityWeight, targetLoad }
    };
  }

  const warmupPool = setupFiltered.filter(
    (e) =>
      e.session_role === "warmup" &&
      (e.discipline_id === disciplineId || e.discipline_id === "movement_prep")
  );
  const cooldownPool = setupFiltered.filter(
    (e) =>
      e.session_role === "cooldown" &&
      (e.discipline_id === disciplineId || e.discipline_id === "movement_prep")
  );
  let mainPool = setupFiltered.filter(
    (e) =>
      e.session_role === "main" &&
      e.discipline_id === disciplineId &&
      !hasTag(e, "recovery_mobility")
  );

  mainPool = [...mainPool].sort(
    (a, b) =>
      scoreMainExercise(b, specificityWeight, daysToGoal) -
      scoreMainExercise(a, specificityWeight, daysToGoal)
  );

  const budget = adjustedTarget * 1.1;
  const main = [];
  let sum = 0;
  for (const ex of mainPool) {
    if (sum + ex.estimated_load_units <= budget) {
      main.push(blockFromExercise(ex, loadTier));
      sum += ex.estimated_load_units;
    }
    if (sum >= adjustedTarget * 0.82) break;
  }
  if (!main.length && mainPool.length) {
    const ex = mainPool[0];
    main.push(blockFromExercise(ex, loadTier));
    sum = ex.estimated_load_units;
  }

  const warmup = pickFromPool(
    warmupPool,
    fo.warmup_count ?? 2
  ).map((ex) => blockFromExercise(ex, "standard"));
  const cooldown = pickFromPool(
    cooldownPool,
    fo.cooldown_count ?? 1
  ).map((ex) => blockFromExercise(ex, "standard"));

  const session_mode =
    loadTier === "high" ? "power_volume" : "standard_endurance_strength";

  return {
    session_mode,
    load_tier: loadTier,
    warmup,
    main,
    cooldown,
    allocatedLoad: sum,
    adjustedTarget,
    intensityScale,
    message: main.length
      ? null
      : "No main-set exercises match this discipline and setup.",
    meta: { daysToGoal, specificityWeight, targetLoad }
  };
}

/**
 * Plain-language session rationale for the "Why" layer.
 */
export function buildSessionWhyLine({
  tsb,
  periodKey,
  sessionMode,
  loadTier,
  specificityWeight
}) {
  const parts = [];
  if (sessionMode === "recovery_mobility") {
    parts.push(
      "Today is a Recovery / Mobility session because target load after readiness and specificity is in the low band."
    );
  } else if (loadTier === "high") {
    parts.push(
      "Today emphasizes volume or intensity because target load is in the high band."
    );
  } else {
    parts.push("Today is a standard strength or conditioning session.");
  }
  if (tsb > 8 && sessionMode !== "recovery_mobility") {
    parts.push(
      "Freshness is elevated, so the main set can bias crisp intent and quality bar speed on primary lifts."
    );
  }
  parts.push(
    `Your TSB is ${tsb.toFixed(1)} (positive means fresher than short-term fatigue).`
  );
  parts.push(`You are in the "${periodKey}" phase.`);
  parts.push(
    `Race specificity weight is ${specificityWeight.toFixed(2)}; sport-specific movements are prioritized more as the goal approaches.`
  );
  return parts.join(" ");
}
