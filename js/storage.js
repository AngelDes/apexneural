/**
 * Client-side persistence for athlete + knowledge.
 * Bundled JSON under /data is the default; edits live in localStorage until reset.
 */

import { loadJson } from "./io.js";

export const STORAGE_KEY = "training.app.v1";

export async function loadAppData() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      const o = JSON.parse(raw);
      if (o && o.athlete && o.knowledge) {
        return {
          athlete: o.athlete,
          knowledge: o.knowledge,
          source: "local"
        };
      }
    } catch {
      /* fall through */
    }
  }
  const [athlete, knowledge] = await Promise.all([
    loadJson("data/athlete.json"),
    loadJson("data/knowledge.json")
  ]);
  return { athlete, knowledge, source: "default" };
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
