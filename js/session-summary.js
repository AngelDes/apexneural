/**
 * Plain-text session summary for Apple Notes / Coros manual logs.
 */

function doseLine(dose) {
  const parts = [];
  if (dose.sets != null) parts.push(`${dose.sets} sets`);
  if (dose.reps != null) parts.push(`${dose.reps} reps`);
  if (dose.time_min != null) parts.push(`${dose.time_min} min`);
  if (dose.notes) parts.push(dose.notes);
  return parts.join(" · ");
}

function blockLine(block, actual) {
  const planned = doseLine(block.dose);
  const a = actual || {};
  const actualBits = [];
  const repVal = a.actual_reps;
  const wVal = a.actual_weight_kg;
  const tVal = a.actual_time_min;
  if (repVal !== undefined && repVal !== null && String(repVal) !== "")
    actualBits.push(`reps ${repVal}`);
  if (wVal !== undefined && wVal !== null && String(wVal) !== "")
    actualBits.push(`weight_kg ${wVal}`);
  if (tVal !== undefined && tVal !== null && String(tVal) !== "")
    actualBits.push(`time_min ${tVal}`);
  const actualStr = actualBits.length ? `Actual: ${actualBits.join(", ")}` : "";
  return `- ${block.name} (${block.exercise_id})\n  Planned: ${planned}${actualStr ? `\n  ${actualStr}` : ""}`;
}

export function buildSessionSummaryText({
  sessionDate,
  setupLabel,
  disciplineLabel,
  disciplineId,
  sessionMode,
  coachNote,
  whyLine,
  warmup,
  main,
  cooldown,
  actualByBlockId
}) {
  const lines = [];
  lines.push(`Training session — ${sessionDate}`);
  lines.push(`Setup: ${setupLabel}`);
  lines.push(`Discipline: ${disciplineLabel}`);
  lines.push(`Session mode: ${sessionMode}`);
  lines.push("");
  lines.push("Why this session:");
  lines.push(whyLine);
  lines.push("");
  lines.push("Coach note:");
  lines.push(coachNote);
  lines.push("");
  if (warmup.length) {
    lines.push("Warm-up");
    warmup.forEach((b) => {
      lines.push(blockLine(b, actualByBlockId[b.block_uid]));
    });
    lines.push("");
  }
  lines.push("Main set");
  main.forEach((b) => {
    lines.push(blockLine(b, actualByBlockId[b.block_uid]));
  });
  lines.push("");
  if (cooldown.length) {
    lines.push("Cool-down");
    cooldown.forEach((b) => {
      lines.push(blockLine(b, actualByBlockId[b.block_uid]));
    });
  }
  lines.push("");
  lines.push("--- Coros manual log (structured text) ---");
  lines.push(buildCorosManualPlainLines(sessionDate, disciplineId, warmup, main, cooldown, actualByBlockId));
  return lines.join("\n");
}

/**
 * Line-oriented block suitable for pasting into a manual workout entry.
 */
function buildCorosManualPlainLines(
  sessionDate,
  disciplineId,
  warmup,
  main,
  cooldown,
  actualByBlockId
) {
  const rows = [];
  rows.push(`session_date=${sessionDate}`);
  rows.push(`discipline_id=${disciplineId}`);
  rows.push("sport_profile=custom_training");
  let i = 1;
  const emit = (b) => {
    const a = actualByBlockId[b.block_uid] || {};
    rows.push(
      `segment_${i}_exercise_id=${b.exercise_id}; name=${b.name}; planned_sets=${b.dose.sets ?? ""}; planned_reps=${b.dose.reps ?? ""}; planned_time_min=${b.dose.time_min ?? ""}; actual_reps=${a.actual_reps ?? ""}; actual_weight_kg=${a.actual_weight_kg ?? ""}; actual_time_min=${a.actual_time_min ?? ""}`
    );
    i += 1;
  };
  warmup.forEach(emit);
  main.forEach(emit);
  cooldown.forEach(emit);
  return rows.join("\n");
}
