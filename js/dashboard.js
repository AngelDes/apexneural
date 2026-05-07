import { loadAppData } from "./storage.js";
import { computeStressBalance } from "./macrocycle.js";
import { daysBetweenUtc } from "./specificity.js";
import { predictSetupDiscipline } from "./briefing.js";

function todayYmd() {
  return new Date().toISOString().slice(0, 10);
}

function addDaysUtcYmd(ymd, deltaDays) {
  const parts = ymd.split("-").map(Number);
  const dt = new Date(
    Date.UTC(parts[0], parts[1] - 1, parts[2] + deltaDays, 12, 0, 0)
  );
  return dt.toISOString().slice(0, 10);
}

function formatDayHeading(ymd) {
  const parts = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
  return new Intl.DateTimeFormat("en", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC"
  }).format(dt);
}

function formatDayShort(ymd) {
  const parts = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
  return new Intl.DateTimeFormat("en", {
    weekday: "short",
    timeZone: "UTC"
  }).format(dt);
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

  const items = [
    `<strong>Planned focus</strong>: ${discLabel} at <mark>${setupLabel}</mark> (${pred.source === "weekly_rhythm" ? "weekly rhythm" : "default"})`,
    `<strong>Phase</strong>: <mark>${athlete.current_phase || "—"}</mark> — match session intent to this block of training.`,
    daysToGoal > 0
      ? `<strong>Race lens</strong>: ${athlete.goal_label || "Goal"} — <mark>${daysToGoal} days</mark> out`
      : daysToGoal === 0
        ? `<strong>Race lens</strong>: <mark>Goal day</mark>`
        : `<strong>Race lens</strong>: past goal date — stay consistent on recovery and habits.`
  ];

  if (Array.isArray(athlete.today_goals) && athlete.today_goals.length) {
    athlete.today_goals.forEach((g) => {
      items.push(typeof g === "string" ? g : String(g));
    });
  }

  items.forEach((html, idx) => {
    const li = document.createElement("li");
    if (idx < 3) li.innerHTML = html;
    else li.textContent = html;
    ul.appendChild(li);
  });
}

function renderWeekSummary(athlete, anchor) {
  const histMap = buildHistoryMap(athlete.history);
  const chartRoot = $("dash-week-chart");
  chartRoot.innerHTML = "";
  let total = 0;
  let daysWithData = 0;
  /** @type {{ ymd: string; load: number | null; notes: string; shortDay: string; longLabel: string }[]} */
  const entries = [];

  for (let i = -6; i <= 0; i++) {
    const ymd = addDaysUtcYmd(anchor, i);
    const row = histMap.get(ymd);
    const load =
      row && typeof row.daily_load === "number" ? row.daily_load : null;
    if (load != null) {
      total += load;
      daysWithData += 1;
    }
    const notes =
      row && row.notes && typeof row.notes === "string"
        ? row.notes.trim()
        : "";
    entries.push({
      ymd,
      load,
      notes,
      shortDay: formatDayShort(ymd),
      longLabel: formatDayHeading(ymd)
    });
  }

  const totalEl = $("dash-week-total");
  if (daysWithData === 0) {
    chartRoot.removeAttribute("role");
    chartRoot.removeAttribute("aria-label");
    chartRoot.removeAttribute("aria-describedby");
    totalEl.textContent =
      "No load entries in this 7-day window — log a session to build the picture.";
    const empty = document.createElement("p");
    empty.className = "dashboard-week-chart-empty";
    empty.textContent =
      "Chart appears after at least one day has a load value in history.";
    chartRoot.appendChild(empty);
    return;
  }

  chartRoot.setAttribute("role", "img");
  chartRoot.setAttribute("aria-describedby", "dash-week-chart-caption");

  totalEl.innerHTML = `<span class="dashboard-week-total-kicker">Week load</span> <span class="dashboard-week-total-nums"><mark>${total}</mark> total · <mark>${daysWithData}</mark> logged days</span><span class="dashboard-week-total-meta"> UTC window ending today</span>`;

  const numericLoads = entries
    .filter((e) => e.load != null)
    .map((e) => /** @type {number} */ (e.load));
  const maxLoad = Math.max(1, ...numericLoads);

  const inner = document.createElement("div");
  inner.className = "dashboard-week-chart-inner";

  const ariaParts = [];
  for (const e of entries) {
    const col = document.createElement("div");
    col.className = "dashboard-week-bar-col";
    const titleBits = [e.longLabel];
    if (e.load != null) titleBits.push(`load ${e.load}`);
    else titleBits.push("no load logged");
    if (e.notes) titleBits.push(e.notes);
    col.title = titleBits.join(" · ");

    const track = document.createElement("div");
    track.className = "dashboard-week-bar-track";
    const fill = document.createElement("div");
    fill.className = "dashboard-week-bar-fill";
    if (e.load == null) {
      fill.classList.add("is-empty");
      fill.style.height = "6%";
    } else {
      const pct = Math.round((e.load / maxLoad) * 100);
      fill.style.height = `${Math.max(pct, 6)}%`;
    }
    track.appendChild(fill);

    const label = document.createElement("span");
    label.className = "dashboard-week-bar-label";
    label.textContent = e.shortDay;

    const val = document.createElement("span");
    val.className =
      e.load == null
        ? "dashboard-week-bar-value is-missing"
        : "dashboard-week-bar-value";
    val.textContent = e.load == null ? "—" : String(e.load);

    if (e.notes) {
      const hint = document.createElement("span");
      hint.className = "dashboard-week-bar-hint";
      hint.setAttribute("aria-hidden", "true");
      hint.textContent = "i";
      hint.title = e.notes;
      col.append(track, label, val, hint);
    } else {
      col.append(track, label, val);
    }

    inner.appendChild(col);
    ariaParts.push(
      e.load == null ? `${e.longLabel}: no entry` : `${e.longLabel}: ${e.load}`
    );
  }

  chartRoot.appendChild(inner);
  chartRoot.setAttribute("aria-label", ariaParts.join(". "));
}

function $(id) {
  return document.getElementById(id);
}

function lastHistoryEntry(history) {
  if (!history || !history.length) return null;
  const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));
  return sorted[sorted.length - 1];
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

  $("dash-goal-label").textContent = athlete.goal_label || "Goal";
  $("dash-goal-date").textContent = athlete.goal_date;
  $("dash-days").textContent =
    daysToGoal > 0 ? `${daysToGoal} days` : daysToGoal === 0 ? "Goal day" : "Past goal";
  $("dash-phase").textContent = athlete.current_phase || "—";
  $("dash-tsb").textContent = stress.tsb.toFixed(1);
  $("dash-ctl").textContent = stress.ctl.toFixed(1);
  $("dash-atl").textContent = stress.atl.toFixed(1);

  if (last) {
    $("dash-last-date").textContent = last.date;
    $("dash-last-load").textContent =
      typeof last.daily_load === "number" ? String(last.daily_load) : "—";
    $("dash-last-notes").textContent = last.notes || "—";
  } else {
    $("dash-last-row").hidden = true;
  }

  const exCount = (knowledge.exercise_library || []).length;
  const setupCount = (knowledge.setups || []).length;
  $("dash-library").textContent = `${exCount} exercises · ${setupCount} setups · ${(knowledge.disciplines || []).length} disciplines`;
}

init().catch((err) => {
  $("dash-error").hidden = false;
  $("dash-error").textContent = err.message;
});
