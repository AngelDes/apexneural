/**
 * Client-side persistence for athlete + knowledge.
 * Bundled JSON under /data is the default; edits live in localStorage until reset.
 */

import { loadJson } from "./io.js";

export const STORAGE_KEY = "training.app.v1";

function normalizeDisplayName(name) {
  const t = String(name || "").trim();
  if (t === "Demo Athlete") return "Angel";
  return t;
}

/**
 * Fill blank profile fields from bundled defaults so localStorage merges
 * (e.g. history-only saves) still show the demo athlete in Settings.
 */
function mergeAthleteWithDefaults(defaultAthlete, storedAthlete) {
  const d = defaultAthlete || {};
  const s = storedAthlete || {};
  const str = (v, fallback) => {
    if (v == null) return fallback;
    const t = String(v).trim();
    return t === "" ? fallback : String(v).trim();
  };
  const num = (v, fallback) =>
    typeof v === "number" && !Number.isNaN(v) ? v : fallback;

  const prefD = d.preferences || {};
  const prefS = s.preferences || {};
  const wdD = d.weekday_default || {};
  const wdS = s.weekday_default || {};

  return {
    ...d,
    ...s,
    athlete_id: str(s.athlete_id, d.athlete_id),
    display_name: normalizeDisplayName(str(s.display_name, d.display_name)),
    goal_date: str(s.goal_date, d.goal_date),
    goal_label: str(s.goal_label, d.goal_label),
    base_macro_weekly_volume: num(s.base_macro_weekly_volume, d.base_macro_weekly_volume),
    current_phase: str(s.current_phase, d.current_phase),
    coros_fatigue: num(s.coros_fatigue, d.coros_fatigue),
    subjective_readiness_1_to_5: num(
      s.subjective_readiness_1_to_5,
      d.subjective_readiness_1_to_5
    ),
    preferences: {
      ...prefD,
      ...prefS,
      default_setup_id: str(prefS.default_setup_id, prefD.default_setup_id),
      default_discipline_id: str(prefS.default_discipline_id, prefD.default_discipline_id)
    },
    weekday_default: {
      ...wdD,
      ...wdS,
      default_setup_id: str(wdS.default_setup_id, wdD.default_setup_id),
      default_discipline_id: str(wdS.default_discipline_id, wdD.default_discipline_id)
    },
    history: Array.isArray(s.history) ? s.history : d.history,
    weekly_rhythm: Array.isArray(s.weekly_rhythm) ? s.weekly_rhythm : d.weekly_rhythm
  };
}

export async function loadAppData() {
  const [defaultAthlete, defaultKnowledge] = await Promise.all([
    loadJson("data/athlete.json"),
    loadJson("data/knowledge.json")
  ]);

  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      const o = JSON.parse(raw);
      if (o && o.athlete && o.knowledge) {
        return {
          athlete: mergeAthleteWithDefaults(defaultAthlete, o.athlete),
          knowledge: o.knowledge,
          source: "local"
        };
      }
    } catch {
      /* fall through */
    }
  }
  return { athlete: defaultAthlete, knowledge: defaultKnowledge, source: "default" };
}

export function saveAppData({ athlete, knowledge }) {
  const payload = {
    athlete,
    knowledge,
    savedAt: new Date().toISOString()
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

export function clearStoredAppData() {
  localStorage.removeItem(STORAGE_KEY);
}

export function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}
