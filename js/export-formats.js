/**
 * Apple Shortcuts: prefer flat top-level string/number keys.
 * Coros / FIT-inspired: session + record timeline shape for manual import or future API.
 */

function flattenSession(athlete, knowledge, sessionMeta, blocks) {
  const flat = {
    export_kind: "apple_shortcuts_session",
    export_version: "1",
    athlete_id: athlete.athlete_id,
    athlete_display_name: athlete.display_name,
    session_date: sessionMeta.session_date,
    discipline_id: sessionMeta.discipline_id,
    setup_id: sessionMeta.setup_id,
    readiness_score: sessionMeta.readiness_score,
    target_load: sessionMeta.target_load,
    specificity_weight: sessionMeta.specificity_weight,
    ctl: sessionMeta.ctl,
    atl: sessionMeta.atl,
    tsb: sessionMeta.tsb,
    block_count: blocks.length
  };
  blocks.forEach((b, i) => {
    const n = i + 1;
    flat[`block_${n}_exercise_id`] = b.exercise_id;
    flat[`block_${n}_name`] = b.name;
    flat[`block_${n}_primary_engine_id`] = b.primary_engine_id;
    flat[`block_${n}_planned_load_units`] = b.planned_load_units;
  });
  return flat;
}

/**
 * FIT file uses typed messages; we mimic a minimal session + records for performance log.
 */
function buildFitStylePerformanceLog(sessionMeta, blocks) {
  const start = new Date(sessionMeta.session_date + "T18:00:00Z").toISOString();
  const records = [];
  let offsetSec = 0;
  for (const b of blocks) {
    records.push({
      timestamp: new Date(
        new Date(start).getTime() + offsetSec * 1000
      ).toISOString(),
      message_type: "record",
      heart_rate_bpm: null,
      power_watts: null,
      cadence_rpm: null,
      distance_m: null,
      accumulated_training_load: b.planned_load_units,
      exercise_name: b.name,
      exercise_id: b.exercise_id
    });
    offsetSec += 600;
  }
  return {
    file_type: "coros_manual_fit_shape_v1",
    session: {
      timestamp: start,
      sport_name: "training",
      sport_profile: {
        name: sessionMeta.discipline_id,
        sub_sport: "exercise"
      },
      total_elapsed_time_s: offsetSec,
      total_timer_time_s: offsetSec,
      training_load: blocks.reduce((s, b) => s + b.planned_load_units, 0)
    },
    laps: [
      {
        timestamp: start,
        total_elapsed_time_s: 0,
        total_timer_time_s: offsetSec
      }
    ],
    records
  };
}

export function buildAppleShortcutsExport(athlete, knowledge, sessionMeta, blocks) {
  return flattenSession(athlete, knowledge, sessionMeta, blocks);
}

export function buildCorosFitStyleExport(sessionMeta, blocks) {
  return buildFitStylePerformanceLog(sessionMeta, blocks);
}

export function downloadJson(filename, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], {
    type: "application/json"
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
