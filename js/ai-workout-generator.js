/**
 * AI Workout Generator — mock API today; swap fetch body when backend is ready.
 *
 * @typedef {Object} AIExercise
 * @property {string} name
 * @property {number} planned_sets
 * @property {number|null} planned_reps
 * @property {string} notes
 * @property {string} tag
 */

const MOCK_DELAY_MS = 2000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function makeBlockUid() {
  return `b_ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function slugId(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 48);
}

/** @type {AIExercise[]} */
const FULL_BODY_DUMBBELL = [
  {
    name: "Goblet squat",
    planned_sets: 3,
    planned_reps: 12,
    notes: "Sit between hips; keep chest tall and elbows inside knees.",
    tag: "general_hypertrophy"
  },
  {
    name: "Dumbbell Romanian deadlift",
    planned_sets: 3,
    planned_reps: 10,
    notes: "Soft knee bend; hinge until hamstrings load, then drive hips forward.",
    tag: "general_hypertrophy"
  },
  {
    name: "Incline dumbbell press",
    planned_sets: 3,
    planned_reps: 10,
    notes: "30–45° bench; control the lowering phase for 2 seconds.",
    tag: "sport_specific"
  },
  {
    name: "Single-arm dumbbell row",
    planned_sets: 3,
    planned_reps: 10,
    notes: "Square hips; pull elbow to hip without rotating the torso.",
    tag: "running_specific_strength"
  }
];

/** @type {AIExercise[]} */
const DEFAULT_STRENGTH = [
  {
    name: "Back squat",
    planned_sets: 4,
    planned_reps: 6,
    notes: "Brace before each rep; aim for consistent depth.",
    tag: "sport_specific"
  },
  {
    name: "Romanian deadlift",
    planned_sets: 3,
    planned_reps: 8,
    notes: "Bar stays close; stop when hamstrings limit range.",
    tag: "general_hypertrophy"
  },
  {
    name: "Bench press",
    planned_sets: 3,
    planned_reps: 8,
    notes: "Leg drive light; touch controlled, no bounce.",
    tag: "general_hypertrophy"
  },
  {
    name: "Farmer carry",
    planned_sets: 3,
    planned_reps: 40,
    notes: "Reps as meters; tall posture, ribs stacked over pelvis.",
    tag: "sport_specific"
  }
];

/** @type {AIExercise} */
const LUNGE_REPLACEMENT = {
  name: "Walking dumbbell lunge",
  planned_sets: 3,
  planned_reps: 10,
  notes: "Reps per leg; short stride if knees track inward.",
  tag: "running_specific_strength"
};

function cloneExercises(list) {
  return list.map((ex) => ({ ...ex }));
}

/**
 * Mock planner: keyword routing + simple refinement (e.g. swap squats → lunges).
 * @param {string} promptText
 * @param {AIExercise[]} previousExercises
 * @returns {AIExercise[]}
 */
function planMockExercises(promptText, previousExercises = []) {
  const p = promptText.toLowerCase().trim();
  const refining = previousExercises.length > 0;

  if (refining) {
    let next = cloneExercises(previousExercises);
    const wantsLunge =
      p.includes("lunge") &&
      (p.includes("replace") || p.includes("swap") || p.includes("instead"));
    const targetsSquat =
      p.includes("squat") || (!p.includes("lunge") && wantsLunge);

    if (wantsLunge && targetsSquat) {
      next = next.map((ex) => {
        if (/squat/i.test(ex.name)) return { ...LUNGE_REPLACEMENT };
        return ex;
      });
      if (!next.some((ex) => /lunge/i.test(ex.name))) {
        next[0] = { ...LUNGE_REPLACEMENT };
      }
      return next;
    }

    if (p.includes("add") && p.includes("core")) {
      next.push({
        name: "Dead bug",
        planned_sets: 3,
        planned_reps: 8,
        notes: "Reps per side; low back stays glued to the floor.",
        tag: "general_prep"
      });
      return next;
    }

    if (p.includes("shorter") || p.includes("less time") || p.includes("30 min")) {
      return next.map((ex) => ({
        ...ex,
        planned_sets: Math.max(2, (ex.planned_sets || 3) - 1)
      }));
    }
  }

  if (
    p.includes("dumbbell") ||
    p.includes("dumbbells") ||
    p.includes("full body") ||
    p.includes("full-body")
  ) {
    return cloneExercises(FULL_BODY_DUMBBELL);
  }

  if (p.includes("pool") || p.includes("swim")) {
    return [
      {
        name: "Easy swim warm-up",
        planned_sets: 1,
        planned_reps: null,
        notes: "8–10 min easy; focus on long exhale underwater.",
        tag: "sport_specific"
      },
      {
        name: "Threshold repeats",
        planned_sets: 6,
        planned_reps: 100,
        notes: "Reps as meters; hold steady effort, not sprint.",
        tag: "sport_specific"
      },
      {
        name: "Kick board intervals",
        planned_sets: 4,
        planned_reps: 50,
        notes: "Reps as meters; cruise 25 easy between hard 50s.",
        tag: "sport_specific"
      },
      {
        name: "Easy swim down",
        planned_sets: 1,
        planned_reps: null,
        notes: "5 min very easy; nasal breathing if comfortable.",
        tag: "general_prep"
      }
    ];
  }

  if (p.includes("recovery") || p.includes("mobility")) {
    return [
      {
        name: "Cat–camel breathing",
        planned_sets: 2,
        planned_reps: 8,
        notes: "Small amplitude; nasal breathing throughout.",
        tag: "recovery_mobility"
      },
      {
        name: "Hip flexor couch stretch",
        planned_sets: 2,
        planned_reps: null,
        notes: "45 sec per side; posterior pelvic tilt.",
        tag: "recovery_mobility"
      },
      {
        name: "Open book thoracic rotation",
        planned_sets: 2,
        planned_reps: 8,
        notes: "Reps per side; keep knees stacked.",
        tag: "recovery_mobility"
      }
    ];
  }

  return cloneExercises(DEFAULT_STRENGTH);
}

/**
 * Calls the AI workout API when configured; otherwise returns a realistic mock.
 *
 * @param {string} promptText
 * @param {{
 *   previousExercises?: AIExercise[],
 *   delayMs?: number,
 *   apiUrl?: string,
 *   signal?: AbortSignal
 * }} [options]
 * @returns {Promise<{ exercises: AIExercise[], source: 'mock' | 'api' }>}
 */
export async function generateAIWorkout(promptText, options = {}) {
  const trimmed = (promptText || "").trim();
  if (!trimmed) {
    throw new Error("Describe the workout you want to build.");
  }

  const { previousExercises = [], delayMs = MOCK_DELAY_MS, apiUrl, signal } =
    options;

  if (apiUrl) {
    const res = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: trimmed, previousExercises }),
      signal
    });
    if (!res.ok) {
      const err = await res.text().catch(() => res.statusText);
      throw new Error(err || `AI request failed (${res.status})`);
    }
    const data = await res.json();
    const exercises = Array.isArray(data.exercises) ? data.exercises : data;
    return { exercises, source: "api" };
  }

  await sleep(delayMs);
  const exercises = planMockExercises(trimmed, previousExercises);
  return { exercises, source: "mock" };
}

/**
 * Map AI exercise objects into checklist blocks for session-partner.
 * @param {AIExercise[]} exercises
 * @param {string} [disciplineId]
 * @returns {object[]}
 */
export function aiExercisesToWorkoutBlocks(exercises, disciplineId = "strength_power") {
  return exercises.map((ex) => {
    const sets = ex.planned_sets ?? 3;
    const reps = ex.planned_reps ?? null;
    return {
      block_uid: makeBlockUid(),
      exercise_id: `ai_${slugId(ex.name)}`,
      name: ex.name,
      primary_engine_id: "knee_dominant",
      discipline_id: disciplineId,
      planned_load_units: 6,
      movement_tags: ex.tag ? [ex.tag] : [],
      required_equipment_tags: [],
      dose: {
        sets,
        reps,
        time_min: reps == null ? 8 : null,
        notes: ex.notes || ""
      }
    };
  });
}
