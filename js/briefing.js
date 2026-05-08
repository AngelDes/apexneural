function formatPhaseLabel(periodKey) {
  if (!periodKey) return "Training";
  return periodKey.charAt(0).toUpperCase() + periodKey.slice(1);
}

/**
 * Human-readable status (no CTL/TSB/ATL numbers).
 */
export function buildHumanReadinessHeadlineHtml(tsb) {
  const fresh = tsb > 0;
  const status = fresh ? "You are Fresh." : "You are Fatigued.";
  const cta = fresh
    ? "Perfect day for a high-intensity session."
    : "Focus on technique or recovery today.";
  return `<span class="human-status">${status}</span><span class="human-cta">${cta}</span>`;
}

/**
 * Map engine preview to plain intensity words (no load numbers).
 */
export function intensityLabelFromPreview(preview, knowledge) {
  const tiers = knowledge.front_office?.target_load_tiers || {};
  const low = Number(tiers.recovery_below) || 52;
  const high = Number(tiers.high_above) || 88;
  const a = preview.adjustedTarget;
  if (preview.loadTier === "recovery") return "Light";
  if (preview.loadTier === "high") return "Maximum";
  const mid = (low + high) / 2;
  if (a < mid) return "Moderate";
  return "Hard";
}

/**
 * One-line session intent for the briefing card.
 */
export function buildTodayFocusLine(disciplineLabel, preview, knowledge) {
  const level = intensityLabelFromPreview(preview, knowledge);
  return `Today's Focus: ${disciplineLabel} - ${level}.`;
}

/**
 * Pin position 0–1 on Recovery | Build | Peak traffic-light bar.
 */
export function effortPinFraction(metrics, preview) {
  const tsb = metrics.stress.tsb;
  const tier = preview.loadTier;
  let x = 0.5;
  if (tier === "recovery" || tsb < -12) x = 0.16;
  else if (tier === "high" && tsb > 4) x = 0.88;
  else if (tier === "high") x = 0.78;
  else if (tsb > 8) x = 0.62;
  else if (tsb > 0) x = 0.48;
  else if (tsb > -10) x = 0.34;
  else x = 0.2;
  return Math.min(0.93, Math.max(0.07, x));
}

/**
 * Morning headline with numeric TSB (legacy / tooling only).
 * @deprecated Prefer buildHumanReadinessHeadlineHtml for athlete-facing UI.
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
 * Ghost line with load numbers (legacy; not shown in default session UI).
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
  if (workout.message) {
    return "Adjust your setup or focus to generate a session.";
  }
  if (workout.session_mode === "recovery_mobility") {
    return `${discipline.label} · Recovery and mobility`;
  }
  if (workout.load_tier === "high") {
    return `${discipline.label} · High-output main set`;
  }
  return `${discipline.label} · Progressive main set`;
}

/**
 * Coach “why” line without CTL/TSB/ATL decimals.
 */
export function buildSessionWhyQualitative({
  tsb,
  periodKey,
  sessionMode,
  loadTier
}) {
  const parts = [];
  if (sessionMode === "recovery_mobility") {
    parts.push(
      "Today is built around recovery and easy movement so you bounce back for harder days."
    );
  } else if (loadTier === "high") {
    parts.push(
      "Today leans into higher output — keep reps crisp and stop before form breaks down."
    );
  } else {
    parts.push(
      "Today is a standard strength or conditioning session — steady work, no heroics."
    );
  }
  if (tsb > 8 && sessionMode !== "recovery_mobility") {
    parts.push(
      "You have room to push quality on the main lifts while staying honest on rest."
    );
  } else if (tsb <= 0) {
    parts.push(
      "Bias patience: fewer grinders, more perfect reps and breathing between efforts."
    );
  }
  parts.push(`Training phase: ${formatPhaseLabel(periodKey)}.`);
  return parts.join(" ");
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
    daysToGoal > 0
      ? `You're on the path toward ${goal}`
      : `Goal window: ${goal}`;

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
