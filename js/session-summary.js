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

function friendlySessionMode(mode) {
  if (!mode) return "—";
  const map = {
    recovery_mobility: "Recovery and mobility",
    strength_power: "Strength and power",
    aerobic_endurance: "Aerobic endurance",
    water_conditioning: "Water conditioning"
  };
  if (map[mode]) return map[mode];
  return mode.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function blockLine(block, actual) {
  const planned = doseLine(block.dose);
  const a = actual || {};
  const actualBits = [];
  const repVal = a.actual_reps;
  const wVal = a.actual_weight_kg;
  const tVal = a.actual_time_min;
  if (repVal !== undefined && repVal !== null && String(repVal) !== "")
    actualBits.push(`${repVal} reps`);
  if (wVal !== undefined && wVal !== null && String(wVal) !== "")
    actualBits.push(`${wVal} kg`);
  if (tVal !== undefined && tVal !== null && String(tVal) !== "")
    actualBits.push(`${tVal} min`);
  const actualStr = actualBits.length ? `Logged: ${actualBits.join(" · ")}` : "";
  return `• ${block.name}\n  Planned: ${planned}${actualStr ? `\n  ${actualStr}` : ""}`;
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
  lines.push(`Where: ${setupLabel}`);
  lines.push(`Focus: ${disciplineLabel}`);
  lines.push(`Session shape: ${friendlySessionMode(sessionMode)}`);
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
  return lines.join("\n");
}

