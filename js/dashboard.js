import { loadAppData } from "./storage.js";
import { computeStressBalance } from "./macrocycle.js";
import { daysBetweenUtc } from "./specificity.js";
import { predictSetupDiscipline } from "./briefing.js";
import {
  resolveHeatMapCells,
  renderTrainingHeatMap,
  generateMockHeatMapDays
} from "./training-heat-map.js";
import { formatPhaseTagLabel } from "./phase-tags.js";
import { mountHeroParticleRunner } from "./hero-particle-runner.js";

const GOAL_HEADER_ICONS = {
  focus: `<svg class="dashboard-goal-header-svg" viewBox="0 0 24 24" width="12" height="12" fill="none" xmlns="http://www.w3.org/2000/svg" focusable="false" aria-hidden="true"><circle cx="12" cy="12" r="7.25" stroke="currentColor" stroke-width="1.35"/><circle cx="12" cy="12" r="3.25" stroke="currentColor" stroke-width="1.2" opacity="0.55"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/></svg>`,
  phase: `<svg class="dashboard-goal-header-svg" viewBox="0 0 24 24" width="12" height="12" fill="none" xmlns="http://www.w3.org/2000/svg" focusable="false" aria-hidden="true"><path d="M5 7.5h14M7 11.5h10M9 15.5h6" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/></svg>`,
  race: `<svg class="dashboard-goal-header-svg" viewBox="0 0 24 24" width="12" height="12" fill="none" xmlns="http://www.w3.org/2000/svg" focusable="false" aria-hidden="true"><path d="M6 19V8.5l3.5-5 3 4.5L16 6l3 5.5V19" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/></svg>`
};

function buildGoalItemMarkup(row, iconKey) {
  return `<div class="dashboard-goal-stack">
    <div class="dashboard-goal-header">
      <span class="dashboard-goal-header-icon">${GOAL_HEADER_ICONS[iconKey]}</span>
      <span class="dashboard-goal-label">${row.label}</span>
    </div>
    <p class="dashboard-goal-text">${row.body}</p>
  </div>`;
}

function todayYmd() {
  return new Date().toISOString().slice(0, 10);
}

function buildHistoryMap(history) {
  const m = new Map();
  for (const row of history || []) {
    if (row && row.date) m.set(row.date, row);
  }
  return m;
}

function renderTodaysGoals(athlete, knowledge, anchor, daysToGoal) {
  const ul = $("dash-goals-list");
  ul.innerHTML = "";
  const pred = predictSetupDiscipline(athlete, anchor);
  const setup = (knowledge.setups || []).find((s) => s.id === pred.setup_id);
  const disc = (knowledge.disciplines || []).find((d) => d.id === pred.discipline_id);
  const setupLabel = setup?.label || pred.setup_id || "—";
  const discLabel = disc?.label || pred.discipline_id || "—";

  const raceBody =
    daysToGoal > 0
      ? `${athlete.goal_label || "Your goal"} is still ahead — keep rhythm and recovery honest.`
      : daysToGoal === 0
        ? `<mark>Goal day</mark> — stay present and trust the prep.`
        : `Past the goal date — consistency and recovery still earn the next breakthrough.`;

  const plannedSource =
    pred.source === "weekly_rhythm"
      ? "from your weekly plan"
      : "from your saved defaults";

  const phaseKey = athlete.current_phase || "";
  const phaseLabel = phaseKey ? formatPhaseTagLabel(phaseKey) : "—";

  const structuredItems = [
    {
      icon: "focus",
      label: "Planned focus",
      body: `${discLabel} at <mark>${setupLabel}</mark> (${plannedSource})`
    },
    {
      icon: "phase",
      label: "Phase",
      body: `Focusing on <strong class="dashboard-goal-keyword">${phaseLabel}</strong> — match session intent to this block of training.`
    },
    {
      icon: "race",
      label: "Race lens",
      body: raceBody
    }
  ];

  structuredItems.forEach((row, index) => {
    const li = document.createElement("li");
    li.className =
      index === 0
        ? "dashboard-goal-item dashboard-goal-item--primary"
        : "dashboard-goal-item dashboard-goal-item--neutral";
    li.innerHTML = buildGoalItemMarkup(row, row.icon);
    ul.appendChild(li);
  });

  if (Array.isArray(athlete.today_goals) && athlete.today_goals.length) {
    athlete.today_goals.forEach((g) => {
      const li = document.createElement("li");
      li.className =
        "dashboard-goal-item dashboard-goal-item--neutral dashboard-goal-item--plain";
      const wrap = document.createElement("div");
      wrap.className = "dashboard-goal-stack";
      const span = document.createElement("span");
      span.className = "dashboard-goal-text";
      span.textContent = typeof g === "string" ? g : String(g);
      wrap.appendChild(span);
      li.appendChild(wrap);
      ul.appendChild(li);
    });
  }
}

function renderWeekSummary(athlete, anchor) {
  const histMap = buildHistoryMap(athlete.history);
  const chartRoot = $("dash-week-chart");
  const totalEl = $("dash-week-total");

  const mockDays = generateMockHeatMapDays(anchor);
  const cells = resolveHeatMapCells(anchor, histMap, {
    useMockWhenMissing: true,
    mockDays
  });

  const stats = renderTrainingHeatMap(chartRoot, cells, anchor);
  const loggedFromHistory = cells.filter(
    (c) =>
      !c.isFuture &&
      histMap.has(c.date) &&
      typeof histMap.get(c.date)?.daily_load === "number"
  ).length;

  if (loggedFromHistory === 0) {
    totalEl.innerHTML =
      'Preview uses demo volume data — <mark>log sessions</mark> to replace squares with your history.';
  } else {
    totalEl.textContent = `${stats.activeDays} training days in the last 5 weeks · ${stats.highDays} high-volume days (UTC).`;
  }
}

function $(id) {
  return document.getElementById(id);
}

function lastHistoryEntry(history) {
  if (!history || !history.length) return null;
  const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));
  return sorted[sorted.length - 1];
}

function trendingCardFromTsb(tsb) {
  const fresh = tsb > 0;
  return {
    status: fresh ? "Fresh" : "Fatigued",
    subtext: fresh
      ? "Perfect day for a high-intensity session."
      : "Focus on technique or recovery today.",
    fresh
  };
}

function formatSessionModeLabel(key) {
  if (!key) return "";
  return String(key).replace(/_/g, " ").toUpperCase();
}

function extractSessionModeFromEntry(entry) {
  if (!entry) return null;
  if (entry.session_mode) return entry.session_mode;
  const notes = entry.notes;
  if (!notes || typeof notes !== "string") return null;
  const trimmed = notes.trim();
  const sessionMatch = trimmed.match(/^session\s+([\w_]+)/i);
  if (sessionMatch) return sessionMatch[1];
  if (/^[a-z]+(_[a-z0-9]+)+$/i.test(trimmed)) return trimmed;
  return null;
}

function humanNotesFromEntry(entry) {
  if (!entry?.notes) return "";
  const notes = String(entry.notes).trim();
  const sessionMatch = notes.match(/^session\s+([\w_]+)(?:\s*[·\-–]\s*(.*))?$/i);
  if (sessionMatch) return (sessionMatch[2] || "").trim();
  if (extractSessionModeFromEntry(entry) === notes) return "";
  return notes;
}

function dailyLoadQualLabel(raw) {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return "—";
  if (raw < 40) return "Light day";
  if (raw < 70) return "Moderate day";
  return "Heavier day";
}

async function init() {
  const { athlete, knowledge } = await loadAppData();
  const anchor = todayYmd();
  const stress = computeStressBalance(
    athlete.history,
    knowledge.macrocycle_model,
    anchor
  );
  const daysToGoal = daysBetweenUtc(anchor, athlete.goal_date);
  const last = lastHistoryEntry(athlete.history);

  renderTodaysGoals(athlete, knowledge, anchor, daysToGoal);
  renderWeekSummary(athlete, anchor);

  const welcomeHeading = $("dash-welcome-h");
  if (welcomeHeading) {
    const name =
      athlete.display_name && String(athlete.display_name).trim();
    welcomeHeading.textContent = name
      ? `Welcome back, ${name}`
      : "Welcome back";
  }

  $("dash-goal-label").textContent = athlete.goal_label || "Goal";
  $("dash-goal-date").textContent = athlete.goal_date || "—";
  $("dash-days").textContent =
    daysToGoal > 0
      ? `${daysToGoal} days out`
      : daysToGoal === 0
        ? "Goal day"
        : "Past goal";

  const phaseKey = athlete.current_phase || "";
  $("dash-phase").textContent = phaseKey ? formatPhaseTagLabel(phaseKey) : "—";

  const trend = trendingCardFromTsb(stress.tsb);
  const trendHero = $("dash-trend-status");
  const trendSub = $("dash-trend-sub");
  if (trendHero) {
    trendHero.textContent = trend.status;
    trendHero.classList.toggle("dashboard-trend-hero--fresh", trend.fresh);
    trendHero.classList.toggle("dashboard-trend-hero--fatigued", !trend.fresh);
  }
  if (trendSub) trendSub.textContent = trend.subtext;

  if (last) {
    $("dash-last-date").textContent = last.date;
    $("dash-last-load").textContent = dailyLoadQualLabel(last.daily_load);

    const sessionTag = $("dash-last-session-tag");
    const modeKey = extractSessionModeFromEntry(last);
    if (sessionTag) {
      if (modeKey) {
        sessionTag.textContent = formatSessionModeLabel(modeKey);
        sessionTag.hidden = false;
      } else {
        sessionTag.textContent = "";
        sessionTag.hidden = true;
      }
    }

    const notesEl = $("dash-last-notes");
    const humanNotes = humanNotesFromEntry(last);
    if (notesEl) {
      if (humanNotes) {
        notesEl.textContent = humanNotes;
        notesEl.hidden = false;
      } else {
        notesEl.textContent = "";
        notesEl.hidden = true;
      }
    }
  } else {
    $("dash-last-row").hidden = true;
  }

  const exCount = (knowledge.exercise_library || []).length;
  const setupCount = (knowledge.setups || []).length;
  $("dash-library").textContent = `${exCount} exercises · ${setupCount} setups · ${(knowledge.disciplines || []).length} disciplines`;
}

const welcomeRunnerSvg = document.getElementById("dash-welcome-runner");
if (welcomeRunnerSvg) mountHeroParticleRunner(welcomeRunnerSvg);

document.getElementById("dash-start-session")?.addEventListener("click", () => {
  sessionStorage.setItem("apex.session.autobegin", "1");
});

init().catch((err) => {
  $("dash-error").hidden = false;
  $("dash-error").textContent = err.message;
});
