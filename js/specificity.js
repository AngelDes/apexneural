/**
 * Race countdown: specificity weight rises as goal_date approaches.
 */

export function daysBetweenUtc(ymdA, ymdB) {
  const a = new Date(ymdA + "T00:00:00Z").getTime();
  const b = new Date(ymdB + "T00:00:00Z").getTime();
  return Math.round((b - a) / 86400000);
}

/**
 * Linear ramp from weight_far_from_goal at >= min_days to weight_at_goal at 0 days.
 */
export function computeSpecificityWeight(goalDateYmd, todayYmd, model) {
  const days = daysBetweenUtc(todayYmd, goalDateYmd);
  if (days <= 0) return model.weight_at_goal;
  const minD = model.min_days_for_ramp ?? 180;
  const t = Math.min(1, Math.max(0, 1 - days / minD));
  const w0 = model.weight_far_from_goal ?? 0.55;
  const w1 = model.weight_at_goal ?? 1;
  return w0 + t * (w1 - w0);
}
