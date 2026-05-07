/**
 * Target_Load = (Base_Macro_Volume * Periodization_Factor) * Readiness_Score
 * Readiness_Score: composite of Coros fatigue (0–1) and subjective (1–5).
 * Fatigue is treated as stress signal: higher fatigue → lower readiness contribution.
 */

export function normalizeSubjectiveToUnit(subjective, minS, maxS) {
  const clamped = Math.min(maxS, Math.max(minS, subjective));
  return (clamped - minS) / (maxS - minS);
}

/**
 * @param {object} params
 * @param {number} params.corosFatigue01 - Coros fatigue 0..1 (higher = more fatigued)
 * @param {number} params.subjective1to5
 * @param {{ fatigue_weight: number, subjective_weight: number, subjective_scale_min: number, subjective_scale_max: number }} model
 */
export function computeReadinessScore({ corosFatigue01, subjective1to5 }, model) {
  const freshness = 1 - clamp01(corosFatigue01);
  const subjectiveUnit = normalizeSubjectiveToUnit(
    subjective1to5,
    model.subjective_scale_min,
    model.subjective_scale_max
  );
  const score =
    model.fatigue_weight * freshness + model.subjective_weight * subjectiveUnit;
  return clamp01(score);
}

export function computeTargetLoad({
  baseMacroVolume,
  periodizationFactor,
  readinessScore
}) {
  return baseMacroVolume * periodizationFactor * readinessScore;
}

function clamp01(x) {
  return Math.min(1, Math.max(0, x));
}
