/**
 * Last 5 weeks — standard calendar grid (7 day columns × 5 week rows) with workout icons.
 */

export const HEAT_DAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"];

export const VOLUME_LABELS = {
  0: "Rest",
  1: "Light",
  2: "Medium",
  3: "High"
};

/** @typedef {'swim' | 'run' | 'strength' | 'rest'} WorkoutType */

const DAY_COLUMNS = 7;
const WEEK_ROWS = 5;

const ICON_SVGS = {
  strength: `<svg class="training-heat-map__svg" viewBox="0 0 24 24" width="15" height="15" fill="none" xmlns="http://www.w3.org/2000/svg" focusable="false" aria-hidden="true"><path d="M5 10.5a1.75 1.75 0 1 1 0-3.5 1.75 1.75 0 0 1 0 3.5Zm14 0a1.75 1.75 0 1 1 0-3.5 1.75 1.75 0 0 1 0 3.5ZM8.5 10h7v4h-7v-4Z" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/></svg>`,
  swim: `<svg class="training-heat-map__svg" viewBox="0 0 24 24" width="15" height="15" fill="none" xmlns="http://www.w3.org/2000/svg" focusable="false" aria-hidden="true"><path d="M2.5 13.25c2.4-1.35 4.1-1.35 6.5 0s4.1 1.35 6.5 0 4.1-1.35 6.5 0" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/><path d="M2.5 16.75c2.4-1.35 4.1-1.35 6.5 0s4.1 1.35 6.5 0 4.1-1.35 6.5 0" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" opacity="0.5"/></svg>`,
  run: `<svg class="training-heat-map__svg" viewBox="0 0 24 24" width="15" height="15" fill="none" xmlns="http://www.w3.org/2000/svg" focusable="false" aria-hidden="true"><circle cx="14" cy="6" r="1.6" stroke="currentColor" stroke-width="1.2"/><path d="M7.5 20 10 13.5l2.2 1.2 2.3-4.2 3.5 1.8" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  rest: `<svg class="training-heat-map__svg" viewBox="0 0 24 24" width="15" height="15" fill="none" xmlns="http://www.w3.org/2000/svg" focusable="false" aria-hidden="true"><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>`
};

export function addDaysUtcYmd(ymd, deltaDays) {
  const parts = ymd.split("-").map(Number);
  const dt = new Date(
    Date.UTC(parts[0], parts[1] - 1, parts[2] + deltaDays, 12, 0, 0)
  );
  return dt.toISOString().slice(0, 10);
}

function mondayOfWeekUtc(ymd) {
  const parts = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
  const dow = dt.getUTCDay();
  const toMonday = dow === 0 ? -6 : 1 - dow;
  return addDaysUtcYmd(ymd, toMonday);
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

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** @returns {0|1|2|3} */
export function dailyLoadToVolume(load) {
  if (load == null || !Number.isFinite(load) || load <= 0) return 0;
  if (load < 40) return 1;
  if (load < 70) return 2;
  return 3;
}

/** @returns {0|1|2|3} */
export function mockVolumeForDate(ymd) {
  const bucket = hashString(ymd) % 100;
  if (bucket < 28) return 0;
  if (bucket < 52) return 1;
  if (bucket < 76) return 2;
  return 3;
}

/** @returns {WorkoutType} */
export function mockTypeForDate(ymd) {
  const volume = mockVolumeForDate(ymd);
  if (volume === 0) return "rest";
  const types = ["strength", "run", "swim", "strength", "run"];
  return types[hashString(`${ymd}:type`) % types.length];
}

/** @returns {WorkoutType} */
export function inferWorkoutTypeFromNotes(notes, volume) {
  if (volume === 0) return "rest";
  const n = (notes || "").toLowerCase();
  if (/pool|swim|water|scull/.test(n)) return "swim";
  if (/run|track|tempo|aerobic|long run|bike/.test(n)) return "run";
  if (/strength|gym|squat|lift|press|row/.test(n)) return "strength";
  return "strength";
}

/**
 * @typedef {Object} HeatMapCell
 * @property {string} date
 * @property {number} col Day column 0=Mon .. 6=Sun
 * @property {number} row Week row 0=oldest .. 4=current
 * @property {0|1|2|3} load
 * @property {WorkoutType} type
 * @property {boolean} isFuture
 * @property {string} [notes]
 */

/**
 * 35 cells in calendar order: 5 week rows × 7 day columns.
 * @param {string} anchorYmd
 * @returns {HeatMapCell[]}
 */
export function buildHeatMapGrid(anchorYmd) {
  const anchorMonday = mondayOfWeekUtc(anchorYmd);
  /** @type {HeatMapCell[]} */
  const cells = [];

  for (let row = 0; row < WEEK_ROWS; row += 1) {
    const weekMonday = addDaysUtcYmd(anchorMonday, (row - (WEEK_ROWS - 1)) * 7);
    for (let col = 0; col < DAY_COLUMNS; col += 1) {
      const date = addDaysUtcYmd(weekMonday, col);
      cells.push({
        date,
        col,
        row,
        load: 0,
        type: "rest",
        isFuture: date > anchorYmd
      });
    }
  }
  return cells;
}

/**
 * @typedef {Object} HeatMapDayInput
 * @property {string} date
 * @property {0|1|2|3} load
 * @property {WorkoutType} type
 * @property {string} [notes]
 */

/**
 * @param {string} anchorYmd
 * @param {Map<string, { daily_load?: number, notes?: string }>} [historyMap]
 * @param {{ useMockWhenMissing?: boolean, mockDays?: HeatMapDayInput[] }} [options]
 * @returns {HeatMapCell[]}
 */
export function resolveHeatMapCells(anchorYmd, historyMap, options = {}) {
  const { useMockWhenMissing = true, mockDays } = options;
  const mockByDate = new Map(
    (mockDays || generateMockHeatMapDays(anchorYmd)).map((d) => [d.date, d])
  );

  return buildHeatMapGrid(anchorYmd).map((cell) => {
    if (cell.isFuture) {
      return { ...cell, load: 0, type: "rest" };
    }

    const mockRow = mockByDate.get(cell.date);
    const histRow = historyMap?.get(cell.date);
    let load = 0;
    let type = /** @type {WorkoutType} */ ("rest");
    let notes = "";

    if (histRow && typeof histRow.daily_load === "number") {
      load = dailyLoadToVolume(histRow.daily_load);
      notes = typeof histRow.notes === "string" ? histRow.notes.trim() : "";
      type = inferWorkoutTypeFromNotes(notes, load);
    } else if (mockRow) {
      load = /** @type {0|1|2|3} */ (
        Math.max(0, Math.min(3, Math.round(mockRow.load)))
      );
      type = mockRow.type || (load === 0 ? "rest" : "strength");
      notes = mockRow.notes || "";
    } else if (useMockWhenMissing) {
      load = mockVolumeForDate(cell.date);
      type = mockTypeForDate(cell.date);
    }

    if (load === 0) type = "rest";

    return { ...cell, load, type, notes };
  });
}

/**
 * Curated mock week — varied types and loads for a readable demo grid.
 * @param {string} anchorYmd
 * @returns {HeatMapDayInput[]}
 */
export function generateMockHeatMapDays(anchorYmd) {
  const grid = buildHeatMapGrid(anchorYmd).filter((c) => !c.isFuture);

  /** @type {Record<string, { load: 0|1|2|3, type: WorkoutType }>} */
  const patternByRowCol = {
    "0,0": { load: 0, type: "rest" },
    "0,1": { load: 2, type: "strength" },
    "0,2": { load: 1, type: "run" },
    "0,3": { load: 0, type: "rest" },
    "0,4": { load: 3, type: "swim" },
    "0,5": { load: 2, type: "run" },
    "0,6": { load: 0, type: "rest" },
    "1,0": { load: 1, type: "strength" },
    "1,1": { load: 0, type: "rest" },
    "1,2": { load: 2, type: "swim" },
    "1,3": { load: 1, type: "run" },
    "1,4": { load: 0, type: "rest" },
    "1,5": { load: 3, type: "strength" },
    "1,6": { load: 1, type: "run" },
    "2,0": { load: 2, type: "run" },
    "2,1": { load: 3, type: "strength" },
    "2,2": { load: 0, type: "rest" },
    "2,3": { load: 1, type: "swim" },
    "2,4": { load: 2, type: "run" },
    "2,5": { load: 0, type: "rest" },
    "2,6": { load: 1, type: "strength" },
    "3,0": { load: 0, type: "rest" },
    "3,1": { load: 1, type: "swim" },
    "3,2": { load: 2, type: "strength" },
    "3,3": { load: 3, type: "run" },
    "3,4": { load: 0, type: "rest" },
    "3,5": { load: 2, type: "swim" },
    "3,6": { load: 1, type: "run" },
    "4,0": { load: 1, type: "strength" },
    "4,1": { load: 2, type: "run" },
    "4,2": { load: 3, type: "swim" },
    "4,3": { load: 0, type: "rest" },
    "4,4": { load: 2, type: "strength" },
    "4,5": { load: 1, type: "run" },
    "4,6": { load: 0, type: "rest" }
  };

  return grid.map((cell) => {
    const key = `${cell.row},${cell.col}`;
    const preset = patternByRowCol[key];
    if (preset) {
      return { date: cell.date, load: preset.load, type: preset.type, notes: "" };
    }
    const load = mockVolumeForDate(cell.date);
    return {
      date: cell.date,
      load,
      type: mockTypeForDate(cell.date),
      notes: ""
    };
  });
}

function typeLabel(type) {
  const map = {
    swim: "Swim",
    run: "Run",
    strength: "Strength",
    rest: "Rest"
  };
  return map[type] || type;
}

/**
 * @param {HTMLElement} root
 * @param {HeatMapCell[]} cells
 */
export function renderTrainingHeatMap(root, cells) {
  if (!root) return;

  root.innerHTML = "";
  const pastCells = cells.filter((c) => !c.isFuture);
  const activeDays = pastCells.filter((c) => c.load > 0).length;
  const highDays = pastCells.filter((c) => c.load === 3).length;

  const ariaParts = cells.map((c) => {
    const label = formatDayHeading(c.date);
    if (c.isFuture) return `${label}: upcoming`;
    const extra = c.notes ? `; ${c.notes}` : "";
    return `${label}: ${typeLabel(c.type)}, ${VOLUME_LABELS[c.load]} load${extra}`;
  });

  root.setAttribute("role", "img");
  root.setAttribute("aria-label", ariaParts.join(". "));

  const grid = document.createElement("div");
  grid.className = "training-heat-map__grid";

  const sorted = [...cells].sort((a, b) => {
    if (a.row !== b.row) return a.row - b.row;
    return a.col - b.col;
  });

  for (const cell of sorted) {
    const el = document.createElement("span");
    el.className = "training-heat-map__cell";
    el.dataset.load = String(cell.load);
    el.dataset.type = cell.type;
    if (cell.isFuture) el.classList.add("training-heat-map__cell--future");
    el.setAttribute(
      "title",
      `${formatDayHeading(cell.date)} · ${typeLabel(cell.type)} · ${
        cell.isFuture ? "Upcoming" : VOLUME_LABELS[cell.load]
      }${cell.notes ? ` · ${cell.notes}` : ""}`
    );

    const iconWrap = document.createElement("span");
    iconWrap.className = "training-heat-map__icon";
    iconWrap.innerHTML = ICON_SVGS[cell.type] || ICON_SVGS.rest;
    el.appendChild(iconWrap);
    grid.appendChild(el);
  }

  root.appendChild(grid);

  return { activeDays, highDays, totalPast: pastCells.length };
}
