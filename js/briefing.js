function formatPhaseLabel(periodKey) {
  if (!periodKey) return "Training";
  return periodKey.charAt(0).toUpperCase() + periodKey.slice(1);
}

/**
 * Morning headline: phase, TSB freshness, call to action.
 */
export function buildMorningHeadline(metrics, preview, knowledge) {
  const phase = formatPhaseLabel(metrics.periodKey);
  const tsb = metrics.stress.tsb;
  const sign = tsb > 0 ? "+" : "";
  let freshness = "Balanced";
  if (tsb > 8) freshness = "Fresh";
  else if (tsb < -10) freshness = "Fatigued";

  let tail = "Ready to train?";
  if (preview.loadTier === "recovery") {
    tail = "Today skews recovery-forward unless you dial readiness up.";
  } else if (preview.loadTier === "high") {
    tail = "Ready for a high-output session?";
  } else if (tsb > 8) {
    tail = "Ready for a high-output session?";
  }

  return `You’re in a ${phase} phase with a ${freshness} TSB (${sign}${tsb.toFixed(1)}). ${tail}`;
}

/**
 * Ghost line while sliding subjective readiness (before confirm).
 */
export function buildGhostPreviewLine(metrics, preview, knowledge) {
  const tiers = knowledge.front_office?.target_load_tiers || {};
  const tierLabel =
    preview.loadTier === "recovery"
      ? "Recovery / mobility bias likely"
      : preview.loadTier === "high"
        ? "Higher volume / intensity bias likely"
        : "Standard session bias";
  return `Ghost preview at subjective ${metrics.subjective}/5: target load ${metrics.targetLoad.toFixed(1)} → adjusted ${preview.adjustedTarget.toFixed(1)} · ${tierLabel} (thresholds recovery ≤ ${tiers.recovery_below ?? 52}, high ≥ ${tiers.high_above ?? 88}). Readiness ${metrics.readinessScore.toFixed(2)}.`;
}

/**
 * Short headline once the session is built (session-first hero).
 */
export function buildSessionGoalHeadline(discipline, workout) {
  if (workout.message) return "Fix setup or discipline to generate a session";
  const bits = [discipline.label];
  if (workout.session_mode === "recovery_mobility") {
    bits.push("Recovery & mobility");
  } else if (workout.load_tier === "high") {
    bits.push("High-output main set");
  } else {
    bits.push("Progressive main set");
  }
  bits.push(`Target band: ${workout.load_tier}`);
  return bits.join(" · ");
}

/**
 * Physiological "hook" at top of workout card.
 */
export function buildPhysiologicalWhyHook({
  disciplineId,
  sessionMode,
  goalLabel,
  daysToGoal,
  periodKey
}) {
  const goal = goalLabel || "your goal event";
  const horizon =
    daysToGoal > 0 ? `${daysToGoal} days to ${goal}` : `Goal window: ${goal}`;

  if (sessionMode === "recovery_mobility") {
    return `${horizon}: today prioritizes circulation, range, and parasympathetic recovery so tomorrow’s hard work still lands.`;
  }
  if (disciplineId === "water_conditioning") {
    return `Building lactate tolerance and stroke economy for ${goal} — ${horizon}.`;
  }
  if (disciplineId === "aerobic_endurance") {
    return `Aerobic density and pace discipline toward ${goal} — ${horizon}.`;
  }
  if (disciplineId === "strength_power") {
    return `${formatPhaseLabel(periodKey)} strength exposure to raise force reserves for ${goal} — ${horizon}.`;
  }
  return `Structured work aligned to ${periodKey} and ${goal} — ${horizon}.`;
}

/**
 * Predict setup + discipline from athlete.json weekly_rhythm for anchor weekday.
 * weekday: 0 Sunday .. 6 Saturday (Date.getDay()).
 */
export function predictSetupDiscipline(athlete, anchorYmd) {
  const parts = anchorYmd.split("-").map(Number);
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
  const weekday = d.getUTCDay();
  const rhythm = athlete.weekly_rhythm || [];
  const hit = rhythm.find((r) => Number(r.weekday) === weekday);
  if (hit && hit.setup_id && hit.discipline_id) {
    return { setup_id: hit.setup_id, discipline_id: hit.discipline_id, source: "weekly_rhythm" };
  }
  const def = athlete.weekday_default || athlete.preferences || {};
  return {
    setup_id: def.default_setup_id || def.setup_id,
    discipline_id: def.default_discipline_id || def.discipline_id,
    source: "default"
  };
}
