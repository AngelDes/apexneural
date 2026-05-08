import { loadAppData, saveAppData } from "./storage.js";
import {
  computeReadinessScore,
  computeTargetLoad
} from "./readiness.js";
import { computeStressBalance } from "./macrocycle.js";
import { computeSpecificityWeight, daysBetweenUtc } from "./specificity.js";
import {
  buildStructuredWorkout,
  buildSessionWhyLine,
  createWorkoutBlock,
  previewSessionLoadState
} from "./workout-builder.js";
import {
  listPivotAlternatives,
  listPivotAlternativesDifferentEquipment
} from "./pivot.js";
import { equipmentTagSignature } from "./constraints.js";
import { buildSessionSummaryText } from "./session-summary.js";
import { downloadJson } from "./export-formats.js";
import {
  buildMorningHeadline,
  buildGhostPreviewLine,
  buildSessionGoalHeadline,
  buildPhysiologicalWhyHook,
  predictSetupDiscipline
} from "./briefing.js";

export function todayYmd() {
  return new Date().toISOString().slice(0, 10);
}

function escapeHtmlAttr(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function createSessionPartner($) {
  const state = {
    knowledge: null,
    athlete: null,
    metrics: null,
    workout: null,
    actualByBlockId: {},
    phaseUi: "idle",
    lastPredictionSource: ""
  };

  function getSetup() {
    const id = $("setup-select").value;
    return state.knowledge.setups.find((s) => s.id === id);
  }

  function getDiscipline() {
    const id = $("discipline-select").value;
    return state.knowledge.disciplines.find((d) => d.id === id);
  }

  function getSubjective() {
    return Number($("subjective-range").value);
  }

  function syncSubjectiveOutput() {
    $("subjective-out").textContent = String(getSubjective());
  }

  function computeEngineMetrics() {
    const anchor = $("anchor-date").value || todayYmd();
    const goal = $("goal-date").value || state.athlete.goal_date;
    const fatigue = Number($("coros-fatigue").value);
    const subjective = getSubjective();
    const model = state.knowledge.readiness_model;
    const readinessScore = computeReadinessScore(
      { corosFatigue01: fatigue, subjective1to5: subjective },
      model
    );
    const periodKey = $("phase-select").value;
    const periodFactor =
      state.knowledge.periodization.periodization_factors[periodKey] ?? 1;
    const baseVol =
      Number($("base-volume").value) ||
      state.athlete.base_macro_weekly_volume ||
      state.knowledge.periodization.default_macro_weekly_volume;
    const targetLoad = computeTargetLoad({
      baseMacroVolume: baseVol,
      periodizationFactor: periodFactor,
      readinessScore
    });
    const stress = computeStressBalance(
      state.athlete.history,
      state.knowledge.macrocycle_model,
      anchor
    );
    const spec = computeSpecificityWeight(
      goal,
      anchor,
      state.knowledge.specificity_model
    );
    const daysToGoal = daysBetweenUtc(anchor, goal);
    return {
      readinessScore,
      targetLoad,
      stress,
      specificityWeight: spec,
      periodFactor,
      baseVol,
      anchor,
      goal,
      periodKey,
      daysToGoal,
      subjective,
      fatigue
    };
  }

  function renderEngineReadout(m) {
    const dl = $("engine-readout");
    dl.innerHTML = "";
    const rows = [
      ["Readiness score", m.readinessScore.toFixed(3)],
      ["Target load", m.targetLoad.toFixed(1)],
      ["CTL", m.stress.ctl.toFixed(1)],
      ["ATL", m.stress.atl.toFixed(1)],
      ["TSB", m.stress.tsb.toFixed(1)],
      ["Specificity weight", m.specificityWeight.toFixed(3)],
      ["Days to goal", String(m.daysToGoal)]
    ];
    for (const [dt, dd] of rows) {
      const row = document.createElement("div");
      row.className = "checkin-readout-row";
      const dti = document.createElement("dt");
      dti.textContent = dt;
      const ddi = document.createElement("dd");
      const mk = document.createElement("mark");
      mk.textContent = dd;
      ddi.appendChild(mk);
      row.appendChild(dti);
      row.appendChild(ddi);
      dl.appendChild(row);
    }
  }

  function coachNoteForSetup(setupId) {
    const fo = state.knowledge.front_office || {};
    const map = fo.setup_context_notes || {};
    return map[setupId] || fo.default_coach_note || "";
  }

  function doseDescription(dose) {
    const parts = [];
    if (dose.sets != null) parts.push(`${dose.sets} sets`);
    if (dose.reps != null) parts.push(`${dose.reps} reps`);
    if (dose.time_min != null) parts.push(`${dose.time_min} min`);
    if (dose.notes) parts.push(dose.notes);
    return parts.join(" · ");
  }

  function categorizeSwap(currentEx, alt) {
    const la = currentEx.estimated_load_units || 0;
    const lb = alt.estimated_load_units || 0;
    const sigA = equipmentTagSignature(currentEx);
    const sigB = equipmentTagSignature(alt);
    if (sigA !== sigB && Math.abs(lb - la) <= 1.5) return "Equipment Alternative";
    if (lb < la - 0.5) return "Easier";
    if (lb > la + 0.5) return "Harder";
    if (sigA !== sigB) return "Equipment Alternative";
    return "Alternative";
  }

  function renderExerciseBlock(block, { showSwap }) {
    const article = document.createElement("article");
    article.className = "exercise-block";
    article.dataset.blockUid = block.block_uid;

    const header = document.createElement("header");
    const strong = document.createElement("strong");
    strong.textContent = block.name;
    header.appendChild(strong);
    if (showSwap) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.innerHTML = "<kbd>Swap</kbd>";
      btn.addEventListener("click", () => openSwapDialog(block));
      header.appendChild(btn);
    }
    article.appendChild(header);

    const p = document.createElement("p");
    p.append("Planned: ");
    const mk = document.createElement("mark");
    mk.textContent = doseDescription(block.dose);
    p.appendChild(mk);
    article.appendChild(p);

    const tags = document.createElement("p");
    tags.textContent = `Tags: ${(block.movement_tags || []).join(", ") || "—"}`;
    article.appendChild(tags);

    const log = document.createElement("div");
    log.className = "log-grid";
    log.appendChild(
      makeLogField(block.block_uid, "actual_reps", "Actual reps", "number")
    );
    log.appendChild(
      makeLogField(block.block_uid, "actual_weight_kg", "Weight (kg)", "number")
    );
    log.appendChild(
      makeLogField(block.block_uid, "actual_time_min", "Time (min)", "number")
    );
    article.appendChild(log);
    return article;
  }

  function makeLogField(blockUid, field, labelText, type) {
    const lab = document.createElement("label");
    const span = document.createElement("span");
    span.textContent = labelText;
    const inp = document.createElement("input");
    inp.type = type;
    inp.min = "0";
    inp.step = field === "actual_reps" ? "1" : "0.1";
    inp.dataset.blockUid = blockUid;
    inp.dataset.field = field;
    lab.appendChild(span);
    lab.appendChild(inp);
    return lab;
  }

  function renderPhase(host, blocks, { showSwap }) {
    host.innerHTML = "";
    blocks.forEach((b) => {
      host.appendChild(renderExerciseBlock(b, { showSwap }));
    });
  }

  function openSwapDialog(block) {
    const setup = getSetup();
    const lib = state.knowledge.exercise_library;
    const ex = lib.find((e) => e.id === block.exercise_id);
    if (!ex) return;
    let alts = listPivotAlternativesDifferentEquipment(ex, lib, setup);
    let hint =
      "Same primary target; first choice is a different implement where possible.";
    if (!alts.length) {
      alts = listPivotAlternatives(ex, lib, setup).filter((a) => a.id !== ex.id);
      hint = "No different-equipment match; same-engine options below.";
    }
    const dlg = $("swap-dialog");
    $("swap-dialog-context").textContent = `${hint} Current: ${block.name}.`;
    const altHost = $("swap-alternatives");
    altHost.innerHTML = "";
    alts.forEach((a) => {
      const row = document.createElement("div");
      row.className = "stack";
      const badge = document.createElement("mark");
      badge.textContent = categorizeSwap(ex, a);
      const btn = document.createElement("button");
      btn.type = "button";
      const s = document.createElement("strong");
      s.textContent = a.name;
      btn.appendChild(s);
      btn.append(
        ` — ${(a.required_equipment_tags || []).join(", ")}`
      );
      btn.addEventListener("click", () => {
        applyMainSwap(block.block_uid, a.id);
        dlg.close();
      });
      row.appendChild(badge);
      row.appendChild(btn);
      altHost.appendChild(row);
    });
    if (!alts.length) {
      const em = document.createElement("p");
      em.textContent = "No alternatives available for this setup.";
      altHost.appendChild(em);
    }
    if (typeof dlg.showModal === "function") dlg.showModal();
    else alert($("swap-dialog-context").textContent);
  }

  function applyMainSwap(blockUid, newExerciseId) {
    if (!state.workout) return;
    const ex = state.knowledge.exercise_library.find((e) => e.id === newExerciseId);
    if (!ex) return;
    const idx = state.workout.main.findIndex((b) => b.block_uid === blockUid);
    if (idx === -1) return;
    const tier =
      state.workout.session_mode === "recovery_mobility"
        ? "recovery"
        : state.workout.load_tier;
    state.workout.main[idx] = createWorkoutBlock(ex, tier);
    delete state.actualByBlockId[blockUid];
    renderPhase($("main-host"), state.workout.main, { showSwap: true });
  }

  function gatherActuals() {
    const map = {};
    document.querySelectorAll("[data-block-uid][data-field]").forEach((el) => {
      const uid = el.dataset.blockUid;
      const field = el.dataset.field;
      const val = el.value.trim();
      if (!uid || !field) return;
      if (!map[uid]) map[uid] = {};
      if (val !== "") map[uid][field] = Number.isNaN(Number(val)) ? val : Number(val);
    });
    state.actualByBlockId = map;
    return map;
  }

  function defaultDailyLoad() {
    if (!state.workout) return 0;
    const all = [
      ...state.workout.warmup,
      ...state.workout.main,
      ...state.workout.cooldown
    ];
    return Math.round(all.reduce((s, b) => s + (b.planned_load_units || 0), 0));
  }

  function flattenBlocksForHistory() {
    const all = [
      ...state.workout.warmup,
      ...state.workout.main,
      ...state.workout.cooldown
    ];
    const actuals = gatherActuals();
    return all.map((b) => ({
      block_uid: b.block_uid,
      exercise_id: b.exercise_id,
      name: b.name,
      planned_dose: b.dose,
      planned_load_units: b.planned_load_units,
      actual: actuals[b.block_uid] || {}
    }));
  }

  function applyWeeklyPrediction() {
    const anchor = $("anchor-date").value || todayYmd();
    const pred = predictSetupDiscipline(state.athlete, anchor);
    if (pred.setup_id) $("setup-select").value = pred.setup_id;
    if (pred.discipline_id) $("discipline-select").value = pred.discipline_id;
    state.lastPredictionSource =
      pred.source === "weekly_rhythm"
        ? "Pre-filled from weekly_rhythm for this anchor weekday."
        : "Pre-filled from weekday_default / preferences.";
    $("prediction-note").textContent = state.lastPredictionSource;
  }

  function populateSelects() {
    const k = state.knowledge;
    const setupSel = $("setup-select");
    setupSel.innerHTML = "";
    k.setups.forEach((s) => {
      const o = document.createElement("option");
      o.value = s.id;
      o.textContent = s.label;
      setupSel.appendChild(o);
    });

    const discSel = $("discipline-select");
    discSel.innerHTML = "";
    k.disciplines.forEach((d) => {
      if (d.id === "movement_prep") return;
      const o = document.createElement("option");
      o.value = d.id;
      o.textContent = d.label;
      discSel.appendChild(o);
    });

    const phaseSel = $("phase-select");
    phaseSel.innerHTML = "";
    Object.keys(k.periodization.periodization_factors).forEach((key) => {
      const o = document.createElement("option");
      o.value = key;
      o.textContent = key;
      phaseSel.appendChild(o);
    });
    phaseSel.value = state.athlete.current_phase || "accumulation";

    applyWeeklyPrediction();
  }

  function renderGhostPreviewChart(m, preview) {
    const host = $("ghost-preview-chart");
    if (!host) return;
    const tiers = state.knowledge.front_office?.target_load_tiers || {};
    const low = Number(tiers.recovery_below) || 52;
    const hi = Number(tiers.high_above) || 88;
    const t = m.targetLoad;
    const a = preview.adjustedTarget;
    if (!Number.isFinite(t) || !Number.isFinite(a)) {
      host.innerHTML = "";
      host.hidden = true;
      return;
    }
    const maxScale = Math.max(96, t, a, hi + 2) * 1.05;
    const pad = 10;
    const plotW = 300;
    const xAt = (v) =>
      pad + (Math.min(Math.max(v, 0), maxScale) / maxScale) * plotW;
    let xT = xAt(t);
    let xA = xAt(a);
    if (Math.abs(xT - xA) < 4 && Math.abs(t - a) > 0.05) {
      xA += a <= t ? -4 : 4;
      xA = Math.min(pad + plotW, Math.max(pad, xA));
    }
    const x0 = pad;
    const xL = xAt(low);
    const xH = xAt(hi);
    const xMax = pad + plotW;
    const yBand = 11;
    const hBand = 9;
    const yLine = 25;
    const vbH = 34;
    const aria = `Load scale 0–${maxScale.toFixed(
      0
    )}: recovery threshold ${low}, high threshold ${hi}. Target ${t.toFixed(
      1
    )}, adjusted ${a.toFixed(1)}.`;
    const safeAria = escapeHtmlAttr(aria);
    const bridge =
      Math.abs(t - a) > 0.05
        ? `<line class="gpc-bridge" x1="${xT}" y1="17" x2="${xA}" y2="17" />`
        : "";
    host.innerHTML = `
      <svg class="gpc-svg" viewBox="0 0 320 ${vbH}" role="img" aria-label="${safeAria}">
        <title>${safeAria}</title>
        <rect class="gpc-band-low" x="${x0}" y="${yBand}" width="${Math.max(
      0,
      xL - x0
    )}" height="${hBand}" rx="2" />
        <rect class="gpc-band-mid" x="${xL}" y="${yBand}" width="${Math.max(
      0,
      xH - xL
    )}" height="${hBand}" rx="2" />
        <rect class="gpc-band-high" x="${xH}" y="${yBand}" width="${Math.max(
      0,
      xMax - xH
    )}" height="${hBand}" rx="2" />
        <line class="gpc-tick" x1="${xL}" y1="7" x2="${xL}" y2="${yLine + 3}" />
        <line class="gpc-tick" x1="${xH}" y1="7" x2="${xH}" y2="${yLine + 3}" />
        <line class="gpc-baseline" x1="${x0}" y1="${yLine}" x2="${xMax}" y2="${yLine}" />
        ${bridge}
        <line class="gpc-target" x1="${xT}" y1="9" x2="${xT}" y2="${yLine}" />
        <line class="gpc-adjusted" x1="${xA}" y1="7" x2="${xA}" y2="${yLine + 3}" />
        <text class="gpc-label" x="${xL}" y="7" text-anchor="middle">${low}</text>
        <text class="gpc-label" x="${xH}" y="7" text-anchor="middle">${hi}</text>
      </svg>
      <div class="ghost-preview-chart-legend">
        <span class="gpc-legend-target">Target <strong>${t.toFixed(
          1
        )}</strong></span>
        <span class="gpc-legend-adj">Adjusted <strong>${a.toFixed(
          1
        )}</strong></span>
        <span>Subjective <strong>${m.subjective}/5</strong></span>
        <span>Readiness <strong>${m.readinessScore.toFixed(2)}</strong></span>
      </div>
    `;
    host.hidden = false;
  }

  function updateMorningAndGhost() {
    if (!state.knowledge) return;
    const m = computeEngineMetrics();
    const preview = previewSessionLoadState({
      targetLoad: m.targetLoad,
      specificityWeight: m.specificityWeight,
      tsb: m.stress.tsb,
      recoveryRules: state.knowledge.recovery_rules,
      knowledge: state.knowledge
    });
    const mh = buildMorningHeadline(m, preview, state.knowledge);
    $("morning-headline").innerHTML = mh.replace(
      /TSB \(([^)]+)\)/,
      "TSB (<mark>$1</mark>)"
    );
    const ghost = buildGhostPreviewLine(m, preview, state.knowledge);
    $("ghost-preview-line").innerHTML = ghost
      .replace(/subjective (\d)\/5/, "subjective <mark>$1</mark>/5")
      .replace(/target load ([0-9.]+)/, "target load <mark>$1</mark>")
      .replace(/adjusted ([0-9.]+)/, "adjusted <mark>$1</mark>")
      .replace(/Readiness ([0-9.]+)/, "Readiness <mark>$1</mark>");
    renderEngineReadout(m);
    renderGhostPreviewChart(m, preview);
  }

  function renderSessionModeLine(w) {
    const el = $("session-mode-line");
    if (w.message) {
      el.textContent = w.message;
      return;
    }
    el.innerHTML = "";
    el.append("Session mode ");
    const m1 = document.createElement("mark");
    m1.textContent = w.session_mode;
    el.appendChild(m1);
    el.append(" · Load tier ");
    const m2 = document.createElement("mark");
    m2.textContent = w.load_tier;
    el.appendChild(m2);
    el.append(" · Adjusted target ");
    const m3 = document.createElement("mark");
    m3.textContent = w.adjustedTarget.toFixed(1);
    el.appendChild(m3);
    el.append(" · Intensity scale ");
    const m4 = document.createElement("mark");
    m4.textContent = String(w.intensityScale);
    el.appendChild(m4);
  }

  function initPhaseProgression() {
    const w = state.workout;
    const wrapW = $("wrap-warmup");
    const wrapM = $("wrap-main");
    const wrapC = $("wrap-cooldown");
    const btnW = $("btn-warmup-complete");
    const btnM = $("btn-main-complete");
    const btnC = $("btn-cooldown-complete");
    $("warmup-done-summary").hidden = true;

    wrapW.hidden = false;
    btnW.hidden = true;
    wrapM.hidden = true;
    btnM.hidden = true;
    wrapC.hidden = true;
    btnC.hidden = true;
    $("complete-section").hidden = true;

    if (!w.warmup.length) {
      wrapW.hidden = true;
      wrapM.hidden = false;
      btnM.hidden = false;
      state.phaseUi = "main";
      renderPhase($("main-host"), w.main, { showSwap: true });
    } else {
      wrapM.hidden = true;
      btnW.hidden = false;
      state.phaseUi = "warmup";
      renderPhase($("warmup-host"), w.warmup, { showSwap: false });
    }
    renderPhase($("cooldown-host"), w.cooldown, { showSwap: false });
  }

  function onWarmupComplete() {
    const w = state.workout;
    $("warmup-host").innerHTML = "";
    $("btn-warmup-complete").hidden = true;
    const sum = $("warmup-done-summary");
    sum.hidden = false;
    sum.textContent = `Warm-up complete (${w.warmup.length} segments).`;
    $("wrap-main").hidden = false;
    $("btn-main-complete").hidden = false;
    renderPhase($("main-host"), w.main, { showSwap: true });
    state.phaseUi = "main";
    $("wrap-main").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function onMainComplete() {
    $("btn-main-complete").hidden = true;
    const w = state.workout;
    if (w.cooldown.length) {
      $("wrap-cooldown").hidden = false;
      $("btn-cooldown-complete").hidden = false;
      state.phaseUi = "cooldown";
      $("wrap-cooldown").scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      revealCompleteSection();
    }
  }

  function onCooldownComplete() {
    $("btn-cooldown-complete").hidden = true;
    revealCompleteSection();
  }

  function revealCompleteSection() {
    state.phaseUi = "ready_finish";
    $("complete-section").hidden = false;
    $("daily-load-override").value = "";
    $("daily-load-hint").textContent = `Suggested daily_load from planned units: ${defaultDailyLoad()}`;
    $("session-summary-text").value = "";
    $("history-json-out").textContent = "";
    $("complete-section").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function buildSessionFromCheckIn() {
    state.metrics = computeEngineMetrics();
    const discipline = getDiscipline();
    const setup = getSetup();
    const w = buildStructuredWorkout({
      disciplineId: discipline.id,
      setup,
      exerciseLibrary: state.knowledge.exercise_library,
      targetLoad: state.metrics.targetLoad,
      specificityWeight: state.metrics.specificityWeight,
      recoveryRules: state.knowledge.recovery_rules,
      tsb: state.metrics.stress.tsb,
      anchorYmd: state.metrics.anchor,
      goalYmd: state.metrics.goal,
      knowledge: state.knowledge
    });
    state.workout = w;
    state.actualByBlockId = {};

    $("active-session").hidden = false;
    $("workout-card").hidden = false;
    $("checkin-drawer").open = false;

    const goalHead = $("session-goal-headline");
    goalHead.textContent = buildSessionGoalHeadline(discipline, w);

    $("why-hook-text").textContent = buildPhysiologicalWhyHook({
      disciplineId: discipline.id,
      sessionMode: w.session_mode,
      goalLabel: state.athlete.goal_label,
      daysToGoal: state.metrics.daysToGoal,
      periodKey: state.metrics.periodKey
    });

    if (w.message) {
      $("why-engine-line").textContent =
        "Engine could not assemble blocks — adjust drawer inputs.";
      $("coach-text").textContent = coachNoteForSetup(setup.id);
      renderSessionModeLine(w);
      $("wrap-warmup").hidden = true;
      $("wrap-main").hidden = true;
      $("wrap-cooldown").hidden = true;
      $("complete-section").hidden = true;
      goalHead.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    $("why-engine-line").textContent = buildSessionWhyLine({
      tsb: state.metrics.stress.tsb,
      periodKey: state.metrics.periodKey,
      sessionMode: w.session_mode,
      loadTier: w.load_tier,
      specificityWeight: state.metrics.specificityWeight
    });
    $("coach-text").textContent = coachNoteForSetup(setup.id);
    renderSessionModeLine(w);
    initPhaseProgression();
    goalHead.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function onFinishSession() {
    gatherActuals();
    const setup = getSetup();
    const discipline = getDiscipline();
    const suggested = defaultDailyLoad();
    const overrideVal = $("daily-load-override").value.trim();
    const dailyLoad =
      overrideVal !== "" && !Number.isNaN(Number(overrideVal))
        ? Number(overrideVal)
        : suggested;

    const summary = buildSessionSummaryText({
      sessionDate: state.metrics.anchor,
      setupLabel: setup.label,
      disciplineLabel: discipline.label,
      disciplineId: discipline.id,
      sessionMode: state.workout.session_mode,
      coachNote: coachNoteForSetup(setup.id),
      whyLine: `${$("why-hook-text").textContent} ${$("why-engine-line").textContent}`,
      warmup: state.workout.warmup,
      main: state.workout.main,
      cooldown: state.workout.cooldown,
      actualByBlockId: state.actualByBlockId
    });
    $("session-summary-text").value = summary;

    const historyEntry = {
      date: state.metrics.anchor,
      daily_load: dailyLoad,
      session_mode: state.workout.session_mode,
      load_tier: state.workout.load_tier,
      setup_id: setup.id,
      discipline_id: discipline.id,
      target_load: state.metrics.targetLoad,
      readiness_snapshot: {
        subjective_readiness_1_to_5: state.metrics.subjective,
        coros_fatigue: state.metrics.fatigue,
        readiness_score: state.metrics.readinessScore,
        tsb: state.metrics.stress.tsb,
        specificity_weight: state.metrics.specificityWeight
      },
      exercises: flattenBlocksForHistory()
    };

    const payload = {
      merge_into: "data/athlete.json",
      instruction:
        "Append history_entry to the history array (sorted by date). Adjust daily_load if needed.",
      history_entry: historyEntry
    };
    $("history-json-out").textContent = JSON.stringify(payload, null, 2);

    loadAppData().then(({ athlete: a, knowledge: k }) => {
      a.history = a.history || [];
      const simple = {
        date: historyEntry.date,
        daily_load: historyEntry.daily_load,
        notes: `session ${historyEntry.session_mode || ""}`
      };
      const idx = a.history.findIndex((h) => h.date === simple.date);
      if (idx >= 0) a.history[idx] = { ...a.history[idx], ...simple };
      else a.history.push(simple);
      a.history.sort((x, y) => x.date.localeCompare(y.date));
      saveAppData({ athlete: a, knowledge: k });
    });

    $("ritual-status").innerHTML =
      "<mark>Session logged</mark> — summary copied; history saved in this browser; JSON also downloaded.";
    const ta = $("session-summary-text");
    ta.focus();
    ta.select();
    navigator.clipboard.writeText(ta.value).catch(() => {});
    try {
      downloadJson(`history-snippet-${state.metrics.anchor}.json`, payload);
    } catch {
      /* ignore */
    }
    $("complete-section").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function onCopySummary() {
    const ta = $("session-summary-text");
    ta.select();
    navigator.clipboard.writeText(ta.value).catch(() => {});
  }

  function onDownloadHistory() {
    const text = $("history-json-out").textContent;
    if (!text) return;
    downloadJson(
      `history-snippet-${state.metrics.anchor}.json`,
      JSON.parse(text)
    );
  }

  function wirePlanningInputSync() {
    const ids = [
      "coros-fatigue",
      "anchor-date",
      "goal-date",
      "base-volume",
      "phase-select",
      "setup-select",
      "discipline-select"
    ];
    ids.forEach((id) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener("change", () => {
        if (id === "anchor-date") applyWeeklyPrediction();
        updateMorningAndGhost();
      });
    });
  }

  async function init() {
    const { athlete, knowledge } = await loadAppData();
    state.knowledge = knowledge;
    state.athlete = athlete;
    $("anchor-date").value = todayYmd();
    $("goal-date").value = state.athlete.goal_date;
    $("coros-fatigue").value = String(state.athlete.coros_fatigue);
    $("subjective-range").value = String(
      state.athlete.subjective_readiness_1_to_5 ?? 4
    );
    syncSubjectiveOutput();
    $("base-volume").value = String(state.athlete.base_macro_weekly_volume);
    populateSelects();
    updateMorningAndGhost();

    $("subjective-range").addEventListener("input", () => {
      syncSubjectiveOutput();
      updateMorningAndGhost();
    });

    $("lets-go").addEventListener("click", () => buildSessionFromCheckIn());
    $("checkin-form").addEventListener("submit", (ev) => {
      ev.preventDefault();
    });
    $("btn-warmup-complete").addEventListener("click", onWarmupComplete);
    $("btn-main-complete").addEventListener("click", onMainComplete);
    $("btn-cooldown-complete").addEventListener("click", onCooldownComplete);
    $("finish-session").addEventListener("click", onFinishSession);
    $("copy-summary").addEventListener("click", onCopySummary);
    $("download-history-json").addEventListener("click", onDownloadHistory);
    wirePlanningInputSync();
    $("swap-dialog-close").addEventListener("click", () => $("swap-dialog").close());
  }

  return { init };
}
