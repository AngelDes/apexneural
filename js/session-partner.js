import { loadAppData, saveAppData } from "./storage.js";
import {
  computeReadinessScore,
  computeTargetLoad
} from "./readiness.js";
import { computeStressBalance } from "./macrocycle.js";
import { computeSpecificityWeight, daysBetweenUtc } from "./specificity.js";
import {
  buildStructuredWorkout,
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
  buildHumanReadinessHeadlineHtml,
  buildTodayFocusLine,
  buildSessionGoalHeadline,
  buildPhysiologicalWhyHook,
  buildSessionWhyQualitative,
  effortPinFraction,
  predictSetupDiscipline
} from "./briefing.js";
import {
  getTagGroupValue,
  renderPhaseSegmented,
  renderOptionTags,
  setTagGroupValue
} from "./phase-tags.js";
import {
  generateAIWorkout,
  aiExercisesToWorkoutBlocks
} from "./ai-workout-generator.js";

export function todayYmd() {
  return new Date().toISOString().slice(0, 10);
}

export function createSessionPartner($) {
  const state = {
    knowledge: null,
    athlete: null,
    metrics: null,
    workout: null,
    actualByBlockId: {},
    phaseUi: "idle",
    lastPredictionSource: "",
    finishRevealed: false,
    briefingPaused: false,
    aiGenerating: false,
    lastAIExercises: []
  };

  function getSetup() {
    const id = getTagGroupValue($("setup-select"));
    return state.knowledge.setups.find((s) => s.id === id);
  }

  function getDiscipline() {
    const id = getTagGroupValue($("discipline-select"));
    return state.knowledge.disciplines.find((d) => d.id === id);
  }

  function getSubjective() {
    return Number($("subjective-range").value);
  }

  function subjectiveWord(n) {
    const labels = ["", "Very low", "Low", "Medium", "High", "Very high"];
    return labels[Number(n)] || "Medium";
  }

  function syncReadinessTelemetry() {
    const n = getSubjective();
    const pct = ((n - 1) / 4) * 100;
    const fill = $("subjective-range-fill");
    const needle = $("subjective-range-needle");
    const input = $("subjective-range");
    if (fill) fill.style.width = `${pct}%`;
    if (needle) needle.style.left = `${pct}%`;
    if (input) input.style.setProperty("--readiness-pct", `${pct}%`);
  }

  function syncSubjectiveOutput() {
    $("subjective-out").textContent = subjectiveWord(getSubjective());
    syncReadinessTelemetry();
    syncCheckinSummaryIfVisible();
  }

  function formatCheckinSummaryText() {
    const ready = subjectiveWord(getSubjective()).toUpperCase();
    const setup = getSetup()?.label?.toUpperCase() ?? "—";
    const focus = getDiscipline()?.label?.toUpperCase() ?? "—";
    return `READY: ${ready}  ·  SETUP: ${setup}  ·  FOCUS: ${focus}`;
  }

  function updateCheckinSummaryText() {
    const textEl = $("session-checkin-summary-text");
    if (textEl) textEl.textContent = formatCheckinSummaryText();
  }

  function syncCheckinSummaryIfVisible() {
    const bar = $("session-checkin-summary");
    if (bar?.classList.contains("session-checkin-summary--visible")) {
      updateCheckinSummaryText();
    }
  }

  function showCheckinSummaryBar() {
    const bar = $("session-checkin-summary");
    if (!bar) return;
    updateCheckinSummaryText();
    bar.hidden = false;
    document.body.classList.add("session-has-checkin-summary");
    requestAnimationFrame(() => {
      bar.classList.add("session-checkin-summary--visible");
    });
    $("session-checkin-summary-edit")?.setAttribute("aria-expanded", "false");
  }

  function hideCheckinSummaryBar(instant = false) {
    const bar = $("session-checkin-summary");
    if (!bar || bar.hidden) return;
    bar.classList.remove("session-checkin-summary--visible");
    document.body.classList.remove("session-has-checkin-summary");
    if (instant) {
      bar.hidden = true;
      return;
    }
    const onEnd = (ev) => {
      if (ev.propertyName !== "opacity") return;
      bar.removeEventListener("transitionend", onEnd);
      bar.hidden = true;
    };
    bar.addEventListener("transitionend", onEnd);
    window.setTimeout(() => {
      if (!bar.classList.contains("session-checkin-summary--visible")) {
        bar.hidden = true;
      }
    }, 320);
  }

  function collapseCheckinPanel() {
    const panel = $("session-checkin-panel");
    if (!panel || panel.classList.contains("session-checkin-panel--hidden")) {
      showCheckinSummaryBar();
      return;
    }
    const details = $("advanced-stats");
    if (details) details.open = false;
    panel.classList.add("session-checkin-panel--hidden");
    panel.setAttribute("aria-hidden", "true");
    showCheckinSummaryBar();
  }

  function expandCheckinPanel() {
    const panel = $("session-checkin-panel");
    if (!panel) return;
    hideCheckinSummaryBar(true);
    panel.classList.remove("session-checkin-panel--hidden");
    panel.removeAttribute("aria-hidden");
    const details = $("advanced-stats");
    if (details) details.open = true;
    $("session-checkin-summary-edit")?.setAttribute("aria-expanded", "true");
    panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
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
    const periodKey = getTagGroupValue($("phase-select"));
    const periodFactor =
      state.knowledge.periodization.periodization_factors[periodKey] ?? 1;
    const baseVol =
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

  function formatDoseMeta(dose) {
    const parts = [];
    if (dose.sets != null) {
      const n = dose.sets;
      parts.push(`${n} SET${n === 1 ? "" : "S"}`);
    }
    if (dose.reps != null && dose.reps !== "") {
      const r = dose.reps;
      parts.push(`${r} REP${Number(r) === 1 ? "" : "S"}`);
    }
    if (dose.time_min != null) {
      parts.push(`${dose.time_min} MIN`);
    }
    return parts.join(" · ");
  }

  function formatMovementTag(tag) {
    return String(tag)
      .replace(/_/g, " ")
      .trim()
      .toUpperCase();
  }

  /** Short cue under the title: prescribed notes, then library template notes, then optional fields. */
  function exerciseHelperLine(block) {
    const fromDose = (block.dose?.notes || "").trim();
    if (fromDose) return fromDose;
    const lib = state.knowledge?.exercise_library;
    const ex = Array.isArray(lib)
      ? lib.find((e) => e.id === block.exercise_id)
      : null;
    if (!ex) return "";
    const tpl = ex.dose_template || {};
    const fromTpl = (tpl.notes || tpl.recovery_notes || "").trim();
    if (fromTpl) return fromTpl;
    return (ex.description || ex.cue || "").trim();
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

  function deriveActualFromPlanned(dose) {
    const out = {};
    if (dose.reps != null && dose.reps !== "") {
      const sets = dose.sets ?? 1;
      out.actual_reps = sets * dose.reps;
    }
    if (dose.time_min != null) out.actual_time_min = dose.time_min;
    return out;
  }

  function findBlockByUid(uid) {
    if (!state.workout || !uid) return null;
    const all = [
      ...state.workout.warmup,
      ...state.workout.main,
      ...state.workout.cooldown
    ];
    return all.find((b) => b.block_uid === uid) || null;
  }

  function applyPlannedActualsToCard(card, dose) {
    const vals = deriveActualFromPlanned(dose);
    card.querySelectorAll("[data-block-uid][data-field]").forEach((inp) => {
      const f = inp.dataset.field;
      if (vals[f] != null) inp.value = String(vals[f]);
      else inp.value = "";
    });
  }

  function clearCardActualInputs(card) {
    card.querySelectorAll("[data-block-uid][data-field]").forEach((inp) => {
      inp.value = "";
    });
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

  function renderChecklistCard(block, { showSwap }) {
    const article = document.createElement("article");
    article.className = "exercise-check-card";
    article.dataset.blockUid = block.block_uid;

    const grid = document.createElement("div");
    grid.className = "exercise-check-card__grid";

    const main = document.createElement("div");
    main.className = "exercise-check-card__main";

    const header = document.createElement("header");
    const strong = document.createElement("strong");
    strong.textContent = block.name;
    header.appendChild(strong);
    main.appendChild(header);

    const helperText = exerciseHelperLine(block);
    if (helperText) {
      const helper = document.createElement("p");
      helper.className = "exercise-check-card__helper";
      helper.textContent = helperText;
      main.appendChild(helper);
    }

    const doseMeta = formatDoseMeta(block.dose);
    if (doseMeta) {
      const doseEl = document.createElement("p");
      doseEl.className = "exercise-check-card__dose-meta";
      doseEl.textContent = doseMeta;
      main.appendChild(doseEl);
    }

    const mtags = block.movement_tags || [];
    if (mtags.length) {
      const tagList = document.createElement("div");
      tagList.className = "exercise-check-card__tag-list";
      mtags.forEach((t) => {
        const pill = document.createElement("span");
        pill.className = "exercise-move-tag";
        pill.textContent = formatMovementTag(t);
        tagList.appendChild(pill);
      });
      main.appendChild(tagList);
    }

    const editor = document.createElement("div");
    editor.className = "exercise-check-card__editor";
    editor.setAttribute("hidden", "");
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
    editor.appendChild(log);
    main.appendChild(editor);

    const asideMark = document.createElement("div");
    asideMark.className =
      "exercise-check-card__aside exercise-check-card__aside--mark";
    const markBtn = document.createElement("button");
    markBtn.type = "button";
    markBtn.className = "exercise-check-mark";
    markBtn.setAttribute("aria-pressed", "false");
    markBtn.setAttribute("aria-label", `Mark done: ${block.name}`);
    const ring = document.createElement("span");
    ring.className = "exercise-check-mark__ring";
    ring.setAttribute("aria-hidden", "true");
    const tick = document.createElement("span");
    tick.className = "exercise-check-mark__tick pi pi-check";
    tick.setAttribute("aria-hidden", "true");
    markBtn.appendChild(ring);
    markBtn.appendChild(tick);
    asideMark.appendChild(markBtn);

    const actions = document.createElement("div");
    actions.className = "exercise-check-card__actions";
    if (showSwap) {
      const swapBtn = document.createElement("button");
      swapBtn.type = "button";
      swapBtn.className = "exercise-check-card__action-link";
      swapBtn.textContent = "Swap";
      swapBtn.setAttribute("aria-label", `Swap ${block.name}`);
      swapBtn.addEventListener("click", () => openSwapDialog(block));
      actions.appendChild(swapBtn);
    }
    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "exercise-check-card__action-link exercise-check-card__action-link--edit";
    editBtn.setAttribute("aria-expanded", "false");
    editBtn.setAttribute("aria-label", "Edit logged sets, weight, and time");
    editBtn.title = "Edit numbers";
    editBtn.textContent = "Edit";
    actions.appendChild(editBtn);

    grid.appendChild(asideMark);
    grid.appendChild(main);
    grid.appendChild(actions);
    article.appendChild(grid);
    return article;
  }

  function renderPhase(host, blocks, { showSwap }) {
    host.innerHTML = "";
    blocks.forEach((b) => {
      host.appendChild(renderChecklistCard(b, { showSwap }));
    });
  }

  function setWorkoutProgressVisible(show) {
    const el = $("session-workout-progress");
    if (el) el.hidden = !show;
  }

  function updateWorkoutProgress() {
    const root = $("workout-card");
    if (!root || root.hidden) return;
    const cards = root.querySelectorAll(".exercise-check-card");
    const total = cards.length;
    const done = root.querySelectorAll(".exercise-check-card--done").length;
    const pct = total ? Math.round((done / total) * 100) : 0;

    const fill = $("session-workout-progress-fill");
    const label = $("session-workout-progress-label");
    const bar = $("session-workout-progress-bar");
    if (fill) fill.style.width = `${pct}%`;
    if (label) label.textContent = `${done} / ${total}`;
    if (bar) {
      bar.setAttribute("aria-valuenow", String(pct));
      bar.setAttribute("aria-valuetext", `${done} of ${total} exercises done`);
    }

    if (done < total) {
      state.finishRevealed = false;
      if (!$("complete-section").hidden) {
        $("complete-section").hidden = true;
      }
    } else if (done === total && total > 0 && !state.finishRevealed) {
      state.finishRevealed = true;
      revealCompleteSection();
    }
  }

  function toggleCardDone(markBtn) {
    const card = markBtn.closest(".exercise-check-card");
    if (!card) return;
    const block = findBlockByUid(card.dataset.blockUid);
    if (!block) return;
    const next = markBtn.getAttribute("aria-pressed") !== "true";
    if (next) {
      card.classList.add("exercise-check-card--done");
      markBtn.setAttribute("aria-pressed", "true");
      applyPlannedActualsToCard(card, block.dose);
    } else {
      card.classList.remove("exercise-check-card--done");
      markBtn.setAttribute("aria-pressed", "false");
      clearCardActualInputs(card);
    }
    updateWorkoutProgress();
  }

  function toggleCardEditor(editBtn) {
    const card = editBtn.closest(".exercise-check-card");
    if (!card) return;
    const panel = card.querySelector(".exercise-check-card__editor");
    if (!panel) return;
    const isHidden = panel.hasAttribute("hidden");
    if (isHidden) {
      panel.removeAttribute("hidden");
      editBtn.setAttribute("aria-expanded", "true");
      editBtn.setAttribute("aria-label", "Hide number fields");
      editBtn.title = "Hide";
      editBtn.textContent = "Close";
    } else {
      panel.setAttribute("hidden", "");
      editBtn.setAttribute("aria-expanded", "false");
      editBtn.setAttribute("aria-label", "Edit logged sets, weight, and time");
      editBtn.title = "Edit numbers";
      editBtn.textContent = "Edit";
    }
  }

  function onWorkoutCardClick(ev) {
    const markBtn = ev.target.closest(".exercise-check-mark");
    if (markBtn && $("workout-card").contains(markBtn)) {
      ev.preventDefault();
      toggleCardDone(markBtn);
      return;
    }
    const editBtn = ev.target.closest(".exercise-check-card__action-link--edit");
    if (editBtn && $("workout-card").contains(editBtn)) {
      ev.preventDefault();
      toggleCardEditor(editBtn);
    }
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
    state.finishRevealed = false;
    updateWorkoutProgress();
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
    if (pred.setup_id) setTagGroupValue($("setup-select"), pred.setup_id);
    if (pred.discipline_id) setTagGroupValue($("discipline-select"), pred.discipline_id);
    state.lastPredictionSource =
      pred.source === "weekly_rhythm"
        ? "Setup and focus were suggested from your weekly rhythm for today."
        : "Setup and focus use your saved defaults.";
    $("prediction-note").textContent = state.lastPredictionSource;
  }

  function populateSelects() {
    const k = state.knowledge;
    const setupItems = k.setups.map((s) => ({ id: s.id, label: s.label }));
    renderOptionTags(
      $("setup-select"),
      setupItems,
      state.athlete.preferences?.default_setup_id ?? "",
      {
        name: "session-setup",
        idPrefix: "setup-select",
        required: true
      }
    );

    const discItems = k.disciplines
      .filter((d) => d.id !== "movement_prep")
      .map((d) => ({ id: d.id, label: d.label }));
    renderOptionTags(
      $("discipline-select"),
      discItems,
      state.athlete.preferences?.default_discipline_id ?? "",
      {
        name: "session-discipline",
        idPrefix: "discipline-select",
        required: true
      }
    );

    const phaseKeys = Object.keys(k.periodization.periodization_factors);
    renderPhaseSegmented(
      $("phase-select"),
      phaseKeys,
      state.athlete.current_phase || "accumulation",
      {
        name: "session-phase",
        idPrefix: "phase-select"
      }
    );

    applyWeeklyPrediction();
  }

  function renderSessionEffortBar(m, preview) {
    const host = $("session-effort-bar");
    if (!host) return;
    const pin = effortPinFraction(m, preview);
    const pct = Math.round(pin * 1000) / 10;
    let zone = "Build";
    let zoneKey = "build";
    if (pin < 0.34) {
      zone = "Recovery";
      zoneKey = "recovery";
    } else if (pin > 0.66) {
      zone = "Peak";
      zoneKey = "peak";
    }
    const zoneReadout = `${zone.toUpperCase()} ZONE`;
    host.innerHTML = `
      <div class="effort-gauge">
        <div class="effort-gauge__rail" aria-hidden="true">
          <div class="effort-gauge__track"></div>
          <span class="effort-gauge__zone-lit effort-gauge__zone-lit--${zoneKey} is-active"></span>
          <div class="effort-gauge__ticks"></div>
          <span class="effort-gauge__needle" style="left:${pct}%"></span>
        </div>
        <p class="effort-gauge__readout">
          <span class="effort-gauge__readout-label">You are here:</span>
          <span class="effort-gauge__readout-value">${zoneReadout}</span>
        </p>
      </div>
    `;
    host.setAttribute(
      "aria-label",
      `Effort zones: recovery, build, and peak. You are here in the ${zone} zone.`
    );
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
    $("morning-headline").innerHTML = buildHumanReadinessHeadlineHtml(
      m.stress.tsb
    );
    const discipline = getDiscipline();
    $("session-intent-line").textContent = buildTodayFocusLine(
      discipline.label,
      preview,
      state.knowledge
    );
    renderSessionEffortBar(m, preview);
    renderEngineReadout(m);
  }

  function renderSessionModeLine(w) {
    const el = $("session-mode-line");
    if (w.message) {
      el.textContent = w.message;
      return;
    }
    const mode =
      w.session_mode === "recovery_mobility"
        ? "Recovery and mobility"
        : w.load_tier === "high"
          ? "High-output session"
          : "Standard training day";
    const effort =
      w.load_tier === "recovery"
        ? "Light effort"
        : w.load_tier === "high"
          ? "Peak effort range"
          : "Moderate effort range";
    el.textContent = `Today's shape: ${mode} · ${effort}.`;
  }

  function initWorkoutLayout() {
    const w = state.workout;
    state.finishRevealed = false;
    $("complete-section").hidden = true;

    const wrapW = $("wrap-warmup");
    const wrapM = $("wrap-main");
    const wrapC = $("wrap-cooldown");

    wrapW.hidden = !w.warmup.length;
    wrapM.hidden = !w.main.length;
    wrapC.hidden = !w.cooldown.length;

    if (!w.warmup.length) $("warmup-host").innerHTML = "";
    else renderPhase($("warmup-host"), w.warmup, { showSwap: false });

    if (!w.main.length) $("main-host").innerHTML = "";
    else renderPhase($("main-host"), w.main, { showSwap: true });

    if (!w.cooldown.length) $("cooldown-host").innerHTML = "";
    else renderPhase($("cooldown-host"), w.cooldown, { showSwap: false });

    const total = w.warmup.length + w.main.length + w.cooldown.length;
    setWorkoutProgressVisible(total > 0);
    state.phaseUi = "workout";
    updateWorkoutProgress();
  }

  function renderWorkoutSkeleton(host, count = 4) {
    host.innerHTML = "";
    host.setAttribute("aria-busy", "true");
    const wrap = document.createElement("div");
    wrap.className = "ai-workout-skeleton-stack";
    wrap.setAttribute("aria-label", "Generating exercises");
    for (let i = 0; i < count; i += 1) {
      const card = document.createElement("article");
      card.className = "exercise-check-card exercise-check-card--skeleton";
      card.innerHTML = `
        <div class="exercise-check-card__grid">
          <div class="exercise-check-card__aside exercise-check-card__aside--mark">
            <span class="ai-workout-skeleton-block ai-workout-skeleton-block--mark"></span>
          </div>
          <div class="exercise-check-card__main">
            <span class="ai-workout-skeleton-block ai-workout-skeleton-block--title"></span>
            <span class="ai-workout-skeleton-block ai-workout-skeleton-block--line"></span>
            <span class="ai-workout-skeleton-block ai-workout-skeleton-block--pills"></span>
          </div>
          <div class="exercise-check-card__actions">
            <span class="ai-workout-skeleton-block ai-workout-skeleton-block--edit"></span>
          </div>
        </div>`;
      wrap.appendChild(card);
    }
    host.appendChild(wrap);
  }

  function setAIGenerateLoading(loading) {
    state.aiGenerating = loading;
    const panel = $("ai-workout-generator");
    const btn = $("ai-workout-generate");
    const spinner = $("ai-workout-generate-spinner");
    const label = $("ai-workout-generate-label");
    const prompt = $("ai-workout-prompt");
    if (panel) panel.classList.toggle("ai-workout-panel--loading", loading);
    if (btn) {
      btn.disabled = loading;
      btn.setAttribute("aria-busy", loading ? "true" : "false");
    }
    if (spinner) spinner.hidden = !loading;
    if (label) {
      label.textContent = loading ? "Building your workout…" : "Generate Workout with AI";
    }
    if (prompt) prompt.disabled = loading;
  }

  function setAIWorkoutStatus(message, { isError = false } = {}) {
    const el = $("ai-workout-status");
    if (!el) return;
    el.textContent = message || "";
    el.classList.toggle("ai-workout-panel__status--error", isError);
  }

  function ensureSessionVisibleForAI() {
    if (!state.metrics) state.metrics = computeEngineMetrics();
    const discipline = getDiscipline();
    const setup = getSetup();

    if (!state.workout) {
      state.workout = {
        session_mode: "standard_endurance_strength",
        load_tier: "standard",
        warmup: [],
        main: [],
        cooldown: [],
        allocatedLoad: 0,
        adjustedTarget: state.metrics.targetLoad,
        intensityScale: 1,
        message: null,
        meta: { daysToGoal: state.metrics.daysToGoal, aiGenerated: true }
      };
    }

    $("active-session").hidden = false;
    $("workout-card").hidden = false;
    $("wrap-warmup").hidden = !state.workout.warmup.length;
    $("wrap-main").hidden = false;
    $("wrap-cooldown").hidden = !state.workout.cooldown.length;

    const goalHead = $("session-goal-headline");
    goalHead.textContent = `AI · ${discipline.label}`;

    $("why-hook-text").textContent =
      "This main set was built from your prompt. Refine it anytime in the AI builder above.";
    $("why-engine-line").textContent = buildSessionWhyQualitative({
      tsb: state.metrics.stress.tsb,
      periodKey: state.metrics.periodKey,
      sessionMode: state.workout.session_mode,
      loadTier: state.workout.load_tier
    });
    $("coach-text").textContent = coachNoteForSetup(setup.id);
    renderSessionModeLine(state.workout);

    if (state.phaseUi === "idle") {
      setSessionCtaToPause();
    }
    state.phaseUi = "workout";
    setWorkoutProgressVisible(true);
  }

  function applyAIMainWorkout(blocks) {
    const previousMain = state.workout?.main || [];
    const previousUids = new Set(previousMain.map((b) => b.block_uid));
    state.workout.main = blocks;
    state.workout.allocatedLoad = blocks.reduce(
      (s, b) => s + (b.planned_load_units || 0),
      0
    );
    if (state.workout.meta) state.workout.meta.aiGenerated = true;

    for (const uid of previousUids) {
      if (!blocks.some((b) => b.block_uid === uid)) {
        delete state.actualByBlockId[uid];
      }
    }

    $("main-host")?.removeAttribute("aria-busy");
    $("wrap-main").hidden = false;
    initWorkoutLayout();
    $("main-host")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function onAIWorkoutGenerate() {
    const promptEl = $("ai-workout-prompt");
    const promptText = promptEl?.value?.trim() || "";
    if (!promptText) {
      setAIWorkoutStatus("Describe the workout you want to build.", { isError: true });
      promptEl?.focus();
      return;
    }

    setAIWorkoutStatus("");
    setAIGenerateLoading(true);
    ensureSessionVisibleForAI();

    const mainHost = $("main-host");
    renderWorkoutSkeleton(mainHost, 4);

    try {
      const refining = state.lastAIExercises.length > 0;
      const { exercises, source } = await generateAIWorkout(promptText, {
        previousExercises: refining ? state.lastAIExercises : []
      });
      state.lastAIExercises = exercises;
      const discipline = getDiscipline();
      const blocks = aiExercisesToWorkoutBlocks(exercises, discipline.id);
      applyAIMainWorkout(blocks);
      const suffix = refining ? "Workout updated from your refinement." : "Workout ready — mark exercises done as you go.";
      setAIWorkoutStatus(
        `${suffix}${source === "mock" ? " (demo AI — connect an API when ready.)" : ""}`
      );
    } catch (err) {
      mainHost.removeAttribute("aria-busy");
      if (state.workout?.main?.length) {
        renderPhase(mainHost, state.workout.main, { showSwap: true });
      } else {
        mainHost.innerHTML = "";
      }
      setAIWorkoutStatus(err.message || "Could not generate workout.", { isError: true });
    } finally {
      setAIGenerateLoading(false);
    }
  }

  function clearSessionPauseChrome() {
    state.briefingPaused = false;
    for (const id of ["workout-card", "session-workout-progress", "session-goal-headline"]) {
      $(id)?.classList.remove("session-region--paused");
    }
  }

  function setSessionCtaToPause() {
    const btn = $("session-start");
    if (!btn) return;
    $("briefing-area")?.classList.add("session-briefing--in-session");
    btn.textContent = "Pause";
    btn.setAttribute("aria-label", "Pause session");
  }

  function toggleBriefingPause() {
    state.briefingPaused = !state.briefingPaused;
    for (const id of ["workout-card", "session-workout-progress", "session-goal-headline"]) {
      $(id)?.classList.toggle("session-region--paused", state.briefingPaused);
    }
    const btn = $("session-start");
    if (btn) btn.textContent = state.briefingPaused ? "Resume" : "Pause";
    btn?.setAttribute(
      "aria-label",
      state.briefingPaused ? "Resume session" : "Pause session"
    );
  }

  function onSessionPrimaryClick() {
    if (state.phaseUi === "idle") {
      buildSessionFromCheckIn();
      return;
    }
    toggleBriefingPause();
  }

  function revealCompleteSection() {
    state.phaseUi = "ready_finish";
    $("complete-section").hidden = false;
    const showNotes = $("show-session-notes");
    const notesPanel = $("session-notes-panel");
    if (showNotes) showNotes.checked = false;
    if (notesPanel) notesPanel.hidden = true;
    $("session-summary-text").value = "";
    $("complete-section").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function buildSessionFromCheckIn() {
    clearSessionPauseChrome();
    collapseCheckinPanel();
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
    $("advanced-stats").open = false;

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
      setWorkoutProgressVisible(false);
      goalHead.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    $("why-engine-line").textContent = buildSessionWhyQualitative({
      tsb: state.metrics.stress.tsb,
      periodKey: state.metrics.periodKey,
      sessionMode: w.session_mode,
      loadTier: w.load_tier
    });
    $("coach-text").textContent = coachNoteForSetup(setup.id);
    renderSessionModeLine(w);
    initWorkoutLayout();
    setSessionCtaToPause();
    $("briefing-area")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  let toastHideTimer = 0;

  function showSessionToast(message) {
    const region = $("app-toast-region");
    if (!region) return;

    const toast = document.createElement("div");
    toast.className = "app-toast";
    toast.setAttribute("role", "status");
    toast.textContent = message;
    region.appendChild(toast);

    requestAnimationFrame(() => {
      toast.classList.add("app-toast--visible");
    });

    window.clearTimeout(toastHideTimer);
    toastHideTimer = window.setTimeout(() => {
      toast.classList.remove("app-toast--visible");
      window.setTimeout(() => toast.remove(), 280);
    }, 3200);
  }

  function buildSessionFinishData() {
    gatherActuals();
    const setup = getSetup();
    const discipline = getDiscipline();
    const dailyLoad = defaultDailyLoad();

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

    return { summary, historyEntry, payload };
  }

  function persistSessionHistory(historyEntry) {
    return loadAppData().then(({ athlete: a, knowledge: k }) => {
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
      return saveAppData({ athlete: a, knowledge: k });
    });
  }

  function onFinishSession() {
    if (!state.workout) {
      showSessionToast("No active workout to save.");
      return;
    }

    const { summary, historyEntry } = buildSessionFinishData();
    $("session-summary-text").value = summary;

    persistSessionHistory(historyEntry)
      .then(() => {
        showSessionToast("Session saved to your history.");
        $("ritual-status").textContent = "";
      })
      .catch((err) => {
        showSessionToast(err?.message || "Could not save session.");
      });

    navigator.clipboard.writeText(summary).catch(() => {});
  }

  function onDownloadSessionJson() {
    if (!state.workout) {
      showSessionToast("No active workout to export.");
      return;
    }

    const { payload } = buildSessionFinishData();
    try {
      downloadJson(`history-snippet-${state.metrics.anchor}.json`, payload);
      showSessionToast("JSON download started.");
    } catch {
      showSessionToast("Could not download JSON.");
    }
  }

  function onCopySummary() {
    const ta = $("session-summary-text");
    ta.select();
    navigator.clipboard.writeText(ta.value).catch(() => {});
  }

  function wirePlanningInputSync() {
    const ids = [
      "coros-fatigue",
      "anchor-date",
      "goal-date",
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
        syncCheckinSummaryIfVisible();
      });
    });
  }

  function syncSessionNotesPanel() {
    const cb = $("show-session-notes");
    const panel = $("session-notes-panel");
    if (!cb || !panel) return;
    panel.hidden = !cb.checked;
  }

  /** Subtle copilot drift while the workout column scrolls (desktop, live session only). */
  function wireCopilotParallax() {
    const copilot = $("ai-workout-generator");
    const workout = $("active-session");
    if (!copilot || !workout) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let ticking = false;

    function clearParallax() {
      copilot.style.removeProperty("--copilot-parallax-y");
      copilot.style.removeProperty("--copilot-parallax-opacity");
    }

    function updateParallax() {
      ticking = false;
      if (
        reducedMotion.matches ||
        workout.hidden ||
        window.innerWidth < 1024
      ) {
        clearParallax();
        return;
      }

      const workoutTop = workout.getBoundingClientRect().top;
      const viewportMid = window.innerHeight * 0.42;
      const range = Math.max(window.innerHeight * 0.55, 1);
      const progress = Math.min(1, Math.max(0, (viewportMid - workoutTop) / range));
      const driftPx = progress * -28;
      const opacity = 1 - progress * 0.12;

      copilot.style.setProperty("--copilot-parallax-y", `${driftPx}px`);
      copilot.style.setProperty(
        "--copilot-parallax-opacity",
        opacity.toFixed(3)
      );
    }

    function scheduleParallax() {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(updateParallax);
      }
    }

    window.addEventListener("scroll", scheduleParallax, { passive: true });
    window.addEventListener("resize", scheduleParallax, { passive: true });
    reducedMotion.addEventListener("change", scheduleParallax);
    new MutationObserver(scheduleParallax).observe(workout, {
      attributes: true,
      attributeFilter: ["hidden"]
    });
    scheduleParallax();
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
    populateSelects();
    updateMorningAndGhost();

    $("subjective-range").addEventListener("input", () => {
      syncSubjectiveOutput();
      updateMorningAndGhost();
    });

    $("session-start").addEventListener("click", onSessionPrimaryClick);
    $("session-checkin-summary-edit")?.addEventListener("click", expandCheckinPanel);
    $("checkin-form")?.addEventListener("change", syncCheckinSummaryIfVisible);
    $("checkin-form").addEventListener("submit", (ev) => {
      ev.preventDefault();
    });
    $("workout-card").addEventListener("click", onWorkoutCardClick);
    $("finish-session").addEventListener("click", onFinishSession);
    $("download-session-json")?.addEventListener("click", onDownloadSessionJson);
    const showNotes = $("show-session-notes");
    if (showNotes) showNotes.addEventListener("change", syncSessionNotesPanel);
    $("copy-summary").addEventListener("click", onCopySummary);
    wirePlanningInputSync();
    $("swap-dialog-close").addEventListener("click", () => $("swap-dialog").close());
    $("ai-workout-generate")?.addEventListener("click", onAIWorkoutGenerate);
    $("ai-workout-prompt")?.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) {
        ev.preventDefault();
        onAIWorkoutGenerate();
      }
    });
    wireCopilotParallax();

    if (sessionStorage.getItem("apex.session.autobegin") === "1") {
      sessionStorage.removeItem("apex.session.autobegin");
      buildSessionFromCheckIn();
    }
  }

  return { init };
}
