/**
 * Rolling CTL / ATL from Athlete_History daily_load series.
 * Gaps in calendar days are filled with missed_day_load_assumption (default 0),
 * so missed days recalibrate stress balance instead of silently advancing templates.
 */

function parseYmd(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function addDaysUtc(date, days) {
  const t = date.getTime() + days * 86400000;
  return new Date(t);
}

function ymdUtc(d) {
  return d.toISOString().slice(0, 10);
}

function buildDailySeries(history, start, end, missedAssumption) {
  const map = new Map();
  for (const row of history) {
    map.set(row.date, typeof row.daily_load === "number" ? row.daily_load : 0);
  }
  const out = [];
  for (let cur = new Date(start); cur <= end; cur = addDaysUtc(cur, 1)) {
    const key = ymdUtc(cur);
    out.push({
      date: key,
      load: map.has(key) ? map.get(key) : missedAssumption
    });
  }
  return out;
}

function expMovingAverage(values, timeConstantDays) {
  if (values.length === 0) return [];
  const alpha = 1 - Math.exp(-1 / timeConstantDays);
  const out = [];
  let prev = values[0];
  out.push(prev);
  for (let i = 1; i < values.length; i++) {
    prev = alpha * values[i] + (1 - alpha) * prev;
    out.push(prev);
  }
  return out;
}

/**
 * @param {Array<{date:string,daily_load:number}>} history
 * @param {{ ctl_time_constant_days: number, atl_time_constant_days: number, missed_day_load_assumption: number }} model
 * @param {string} anchorDateYmd - "today" for rolling window end
 */
export function computeStressBalance(history, model, anchorDateYmd) {
  if (!history.length) {
    return {
      series: [],
      ctl: 0,
      atl: 0,
      tsb: 0,
      windowStart: anchorDateYmd,
      windowEnd: anchorDateYmd
    };
  }
  const dates = history.map((h) => parseYmd(h.date)).sort((a, b) => a - b);
  const start = dates[0];
  const end = parseYmd(anchorDateYmd);
  if (end < start) {
    return {
      series: [],
      ctl: 0,
      atl: 0,
      tsb: 0,
      windowStart: anchorDateYmd,
      windowEnd: anchorDateYmd
    };
  }
  const daily = buildDailySeries(
    history,
    start,
    end,
    model.missed_day_load_assumption ?? 0
  );
  const loads = daily.map((d) => d.load);
  const ctlSeries = expMovingAverage(loads, model.ctl_time_constant_days);
  const atlSeries = expMovingAverage(loads, model.atl_time_constant_days);
  const ctl = ctlSeries[ctlSeries.length - 1] ?? 0;
  const atl = atlSeries[atlSeries.length - 1] ?? 0;
  const tsb = ctl - atl;
  return {
    series: daily.map((d, i) => ({
      date: d.date,
      load: d.load,
      ctl: ctlSeries[i],
      atl: atlSeries[i],
      tsb: ctlSeries[i] - atlSeries[i]
    })),
    ctl,
    atl,
    tsb,
    windowStart: daily[0]?.date,
    windowEnd: daily[daily.length - 1]?.date
  };
}
