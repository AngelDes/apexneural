import {
  loadAppData,
  saveAppData,
  clearStoredAppData,
  deepClone
} from "./storage.js";
import { downloadJson } from "./export-formats.js";
import { getPhaseTagsValue, renderPhaseTags } from "./phase-tags.js";

function $(id) {
  return document.getElementById(id);
}

function parseComma(s) {
  return String(s || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

function fillSelect(sel, options, value) {
  sel.innerHTML = "";
  options.forEach((o) => {
    const opt = document.createElement("option");
    opt.value = o.id;
    opt.textContent = o.label || o.id;
    sel.appendChild(opt);
  });
  if (value && [...sel.options].some((o) => o.value === value)) sel.value = value;
}

let bundle = { athlete: null, knowledge: null };

function readProfileFromDom() {
  const a = bundle.athlete;
  a.athlete_id = $("f-athlete-id").value.trim();
  a.display_name = $("f-display-name").value.trim();
  a.goal_date = $("f-goal-date").value;
  a.goal_label = $("f-goal-label").value.trim();
  a.base_macro_weekly_volume = Number($("f-base-vol").value) || 0;
  a.current_phase = getPhaseTagsValue($("f-phase"));
  a.coros_fatigue = Number($("f-fatigue").value);
  a.subjective_readiness_1_to_5 = Number($("f-subjective").value);
  a.preferences = a.preferences || {};
  a.preferences.default_setup_id = $("f-pref-setup").value;
  a.preferences.default_discipline_id = $("f-pref-disc").value;
  a.weekday_default = a.weekday_default || {};
  a.weekday_default.default_setup_id = $("f-wd-setup").value;
  a.weekday_default.default_discipline_id = $("f-wd-disc").value;
}

function readEngineFromDom() {
  const k = bundle.knowledge;
  k.front_office = k.front_office || {};
  k.front_office.target_load_tiers = k.front_office.target_load_tiers || {};
  k.front_office.target_load_tiers.recovery_below = Number($("f-tier-rec").value);
  k.front_office.target_load_tiers.high_above = Number($("f-tier-high").value);
  k.recovery_rules = k.recovery_rules || {};
  k.recovery_rules.tsb_deload_threshold = Number($("f-tsb-deload").value);
  k.recovery_rules.tsb_cap_intensity_threshold = Number($("f-tsb-cap").value);
}

function readRhythmFromTable() {
  const rows = $("tbody-rhythm").querySelectorAll("tr");
  const rhythm = [];
  rows.forEach((tr) => {
    const wd = tr.querySelector(".r-wd");
    const su = tr.querySelector(".r-setup");
    const di = tr.querySelector(".r-disc");
    const no = tr.querySelector(".r-note");
    if (!wd) return;
    rhythm.push({
      weekday: Number(wd.value),
      setup_id: su.value,
      discipline_id: di.value,
      note: no.value.trim()
    });
  });
  bundle.athlete.weekly_rhythm = rhythm;
}

function readHistoryFromTable() {
  const rows = $("tbody-history").querySelectorAll("tr");
  const hist = [];
  rows.forEach((tr) => {
    const d = tr.querySelector(".h-date");
    const l = tr.querySelector(".h-load");
    const n = tr.querySelector(".h-notes");
    if (!d || !d.value) return;
    hist.push({
      date: d.value,
      daily_load: Number(l.value) || 0,
      notes: n.value.trim() || undefined
    });
  });
  bundle.athlete.history = hist;
}

function readSetupsFromTable() {
  const rows = $("tbody-setups").querySelectorAll("tr");
  const setups = [];
  rows.forEach((tr) => {
    const id = tr.querySelector(".s-id");
    const lab = tr.querySelector(".s-label");
    const tags = tr.querySelector(".s-tags");
    if (!id || !id.value.trim()) return;
    setups.push({
      id: id.value.trim(),
      label: lab.value.trim() || id.value.trim(),
      available_equipment_tags: parseComma(tags.value)
    });
  });
  bundle.knowledge.setups = setups;
}

function readTagsFromTable() {
  const rows = $("tbody-tags").querySelectorAll("tr");
  const tags = [];
  rows.forEach((tr) => {
    const id = tr.querySelector(".t-id");
    const lab = tr.querySelector(".t-label");
    if (!id || !id.value.trim()) return;
    tags.push({ id: id.value.trim(), label: lab.value.trim() || id.value.trim() });
  });
  bundle.knowledge.equipment_tags = tags;
}

function renderRhythm() {
  const tb = $("tbody-rhythm");
  tb.innerHTML = "";
  const setups = bundle.knowledge.setups || [];
  const discs = (bundle.knowledge.disciplines || []).filter(
    (d) => d.id !== "movement_prep"
  );
  (bundle.athlete.weekly_rhythm || []).forEach((row) => {
    const tr = document.createElement("tr");
    const td1 = document.createElement("td");
    const wd = document.createElement("input");
    wd.type = "number";
    wd.className = "r-wd";
    wd.min = "0";
    wd.max = "6";
    wd.value = String(row.weekday ?? 0);
    td1.appendChild(wd);
    const td2 = document.createElement("td");
    const ss = document.createElement("select");
    ss.className = "r-setup";
    fillSelect(ss, setups, row.setup_id);
    td2.appendChild(ss);
    const td3 = document.createElement("td");
    const ds = document.createElement("select");
    ds.className = "r-disc";
    fillSelect(ds, discs, row.discipline_id);
    td3.appendChild(ds);
    const td4 = document.createElement("td");
    const no = document.createElement("input");
    no.type = "text";
    no.className = "r-note";
    no.value = row.note || "";
    td4.appendChild(no);
    const td5 = document.createElement("td");
    const del = document.createElement("button");
    del.type = "button";
    del.className = "settings-row-del";
    del.textContent = "Remove";
    del.addEventListener("click", () => tr.remove());
    td5.className = "settings-form-table__cell--actions";
    td5.appendChild(del);
    tr.append(td1, td2, td3, td4, td5);
    tb.appendChild(tr);
  });
}

function renderHistory() {
  const tb = $("tbody-history");
  tb.innerHTML = "";
  (bundle.athlete.history || []).forEach((row) => {
    const tr = document.createElement("tr");
    tr.className = "settings-ledger-table__row";

    const td1 = document.createElement("td");
    td1.className = "settings-ledger-table__cell";
    const d = document.createElement("input");
    d.type = "date";
    d.className = "h-date";
    d.value = row.date || "";
    td1.appendChild(d);

    const td2 = document.createElement("td");
    td2.className = "settings-ledger-table__cell";
    const l = document.createElement("input");
    l.type = "number";
    l.className = "h-load";
    l.min = "0";
    l.value = String(row.daily_load ?? 0);
    td2.appendChild(l);

    const td3 = document.createElement("td");
    td3.className = "settings-ledger-table__cell";
    const n = document.createElement("input");
    n.type = "text";
    n.className = "h-notes";
    n.value =
      typeof row.notes === "string" ? row.notes : row.notes ? String(row.notes) : "";
    td3.appendChild(n);

    const td4 = document.createElement("td");
    appendLedgerDeleteCell(td4, "Remove history row", () => tr.remove());

    tr.append(td1, td2, td3, td4);
    tb.appendChild(tr);
  });
}

function renderSetups() {
  const tb = $("tbody-setups");
  tb.innerHTML = "";
  (bundle.knowledge.setups || []).forEach((s) => {
    const tr = document.createElement("tr");
    const td1 = document.createElement("td");
    const id = document.createElement("input");
    id.type = "text";
    id.className = "s-id";
    id.value = s.id || "";
    td1.appendChild(id);
    const td2 = document.createElement("td");
    const lab = document.createElement("input");
    lab.type = "text";
    lab.className = "s-label";
    lab.value = s.label || "";
    td2.appendChild(lab);
    const td3 = document.createElement("td");
    const tags = document.createElement("input");
    tags.type = "text";
    tags.className = "s-tags";
    tags.value = (s.available_equipment_tags || []).join(", ");
    td3.appendChild(tags);
    const td4 = document.createElement("td");
    const del = document.createElement("button");
    del.type = "button";
    del.className = "settings-row-del";
    del.textContent = "Remove";
    del.addEventListener("click", () => tr.remove());
    td4.className = "settings-form-table__cell--actions";
    td4.appendChild(del);
    tr.append(td1, td2, td3, td4);
    tb.appendChild(tr);
  });
}

function renderTags() {
  const tb = $("tbody-tags");
  tb.innerHTML = "";
  (bundle.knowledge.equipment_tags || []).forEach((t) => {
    const tr = document.createElement("tr");
    tr.className = "settings-ledger-table__row";

    const td1 = document.createElement("td");
    td1.className = "settings-ledger-table__cell";
    const id = document.createElement("input");
    id.type = "text";
    id.className = "t-id";
    id.value = t.id || "";
    td1.appendChild(id);

    const td2 = document.createElement("td");
    td2.className = "settings-ledger-table__cell";
    const lab = document.createElement("input");
    lab.type = "text";
    lab.className = "t-label";
    lab.value = t.label || "";
    td2.appendChild(lab);

    const td3 = document.createElement("td");
    appendLedgerDeleteCell(td3, `Remove tag ${t.label || t.id || ""}`, () => tr.remove());

    tr.append(td1, td2, td3);
    tb.appendChild(tr);
  });
}

function formatExerciseDosePanel(dose) {
  if (!dose || typeof dose !== "object") return "—";
  const parts = [];
  if (dose.sets != null) parts.push(`${dose.sets} sets`);
  if (dose.reps != null) parts.push(`${dose.reps} reps`);
  if (dose.time_min != null) parts.push(`${dose.time_min} min`);
  if (dose.sets_recovery != null) parts.push(`recovery sets ${dose.sets_recovery}`);
  const n = dose.notes || dose.recovery_notes;
  if (n) parts.push(String(n));
  return parts.length ? parts.join(" · ") : "—";
}

function formatTechLabel(value) {
  if (value == null || value === "") return "";
  return String(value).replace(/_/g, " ").trim().toUpperCase();
}

function appendExTagCell(td, value) {
  const label = formatTechLabel(value);
  if (!label) {
    td.textContent = "—";
    td.classList.add("settings-ledger-table__empty");
    return;
  }
  const tag = document.createElement("span");
  tag.className = "settings-ex-tag";
  tag.textContent = label;
  td.appendChild(tag);
}

const EX_ICON_EDIT = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false"><path d="M4 20h4l10.5-10.5a2.12 2.12 0 0 0-3-3L5 17v3Z" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/><path d="M13.5 6.5l3 3" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/></svg>`;
const EX_ICON_DELETE = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m2 0v12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V7h10Z" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function appendExNameCell(td, ex) {
  const stack = document.createElement("div");
  stack.className = "settings-ex-name-stack";
  const name = document.createElement("span");
  name.className = "settings-ex-name";
  name.textContent = ex.name || "—";
  stack.appendChild(name);
  if (ex.id) {
    const id = document.createElement("span");
    id.className = "settings-ex-id-sub";
    id.textContent = ex.id;
    stack.appendChild(id);
  }
  td.appendChild(stack);
}

function maxExerciseLoadScale(library) {
  const loads = (library || [])
    .map((ex) => Number(ex.estimated_load_units))
    .filter((n) => !Number.isNaN(n) && n >= 0);
  return Math.max(12, ...loads, 0);
}

function appendExLoadGauge(td, load, scale) {
  const num =
    load != null && load !== "" && !Number.isNaN(Number(load)) ? Number(load) : null;
  if (num == null) {
    td.textContent = "—";
    td.classList.add("settings-ledger-table__empty");
    return;
  }
  const gauge = document.createElement("div");
  gauge.className = "settings-ex-load-gauge";
  gauge.setAttribute("role", "img");
  gauge.setAttribute("aria-label", `Estimated load ${num} of ${scale}`);
  const track = document.createElement("div");
  track.className = "settings-ex-load-gauge__track";
  const fill = document.createElement("div");
  fill.className = "settings-ex-load-gauge__fill";
  fill.style.width = `${Math.min(100, Math.max(0, (num / scale) * 100))}%`;
  track.appendChild(fill);
  gauge.appendChild(track);
  td.appendChild(gauge);
}

function createExIconAction(className, label, svg, onClick) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = className;
  btn.setAttribute("aria-label", label);
  btn.innerHTML = svg;
  btn.addEventListener("click", (ev) => {
    ev.stopPropagation();
    onClick();
  });
  return btn;
}

function appendLedgerDeleteCell(td, label, onClick) {
  td.className = "settings-ledger-table__cell settings-ledger-table__cell--actions";
  const actions = document.createElement("div");
  actions.className = "settings-ledger-row-actions";
  actions.appendChild(
    createExIconAction("settings-ledger-row-del", label, EX_ICON_DELETE, onClick)
  );
  td.appendChild(actions);
}

function renderExerciseTable() {
  const tb = $("settings-ex-table-body");
  if (!tb) return;
  tb.innerHTML = "";
  const library = bundle.knowledge.exercise_library || [];
  const loadScale = maxExerciseLoadScale(library);

  library.forEach((ex, i) => {
    const tr = document.createElement("tr");
    tr.className = "settings-ledger-table__row settings-ex-table__row";
    tr.tabIndex = 0;
    tr.addEventListener("click", (ev) => {
      if (ev.target.closest("button")) return;
      openExDialog(i);
    });
    tr.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        openExDialog(i);
      }
    });

    const tdName = document.createElement("td");
    tdName.className = "settings-ledger-table__cell settings-ex-table__cell--name";
    appendExNameCell(tdName, ex);

    const tdRole = document.createElement("td");
    tdRole.className = "settings-ledger-table__cell";
    appendExTagCell(tdRole, ex.session_role);

    const tdDisc = document.createElement("td");
    tdDisc.className = "settings-ledger-table__cell";
    appendExTagCell(tdDisc, ex.discipline_id);

    const tdEngine = document.createElement("td");
    tdEngine.className = "settings-ledger-table__cell";
    appendExTagCell(tdEngine, ex.primary_engine_id);

    const tdLoad = document.createElement("td");
    tdLoad.className = "settings-ledger-table__cell settings-ex-table__cell--load";
    appendExLoadGauge(tdLoad, ex.estimated_load_units, loadScale);

    const tdActions = document.createElement("td");
    tdActions.className = "settings-ledger-table__cell settings-ledger-table__cell--actions";
    const actions = document.createElement("div");
    actions.className = "settings-ledger-row-actions";

    actions.append(
      createExIconAction(
        "settings-ledger-row-del settings-ledger-row-del--edit",
        `Edit ${ex.name || ex.id || "exercise"}`,
        EX_ICON_EDIT,
        () => openExDialog(i)
      ),
      createExIconAction(
        "settings-ledger-row-del",
        `Delete ${ex.name || ex.id || "exercise"}`,
        EX_ICON_DELETE,
        () => {
          const idx = library.findIndex((x) => x.id === ex.id);
          if (idx >= 0) {
            library.splice(idx, 1);
            renderExerciseTable();
          }
        }
      )
    );
    tdActions.appendChild(actions);

    tr.append(tdName, tdRole, tdDisc, tdEngine, tdLoad, tdActions);
    tb.appendChild(tr);
  });
}


function renderLibraryTaxonomy() {
  const discEl = $("library-disciplines");
  const engEl = $("library-engines");
  if (!discEl || !engEl) return;
  discEl.innerHTML = "";
  engEl.innerHTML = "";
  (bundle.knowledge.disciplines || []).forEach((d) => {
    discEl.appendChild(buildTaxonomyGlossaryRow(d.id, d.label || d.id));
  });
  (bundle.knowledge.primary_engines || []).forEach((e) => {
    engEl.appendChild(buildTaxonomyGlossaryRow(e.id, e.label || e.id));
  });
}

function buildTaxonomyGlossaryRow(id, label) {
  const row = document.createElement("div");
  row.className = "settings-taxonomy-glossary__row";
  const token = document.createElement("code");
  token.className = "settings-taxonomy-token";
  token.textContent = id || "—";
  const def = document.createElement("span");
  def.className = "settings-taxonomy-definition";
  def.textContent = label || "—";
  row.append(token, def);
  return row;
}

function wireLibrarySubTabs() {
  const tabMovements = $("settings-library-tab-movements");
  const tabTags = $("settings-library-tab-tags");
  const panelMovements = $("settings-library-panel-movements");
  const panelTags = $("settings-library-panel-tags");
  if (!tabMovements || !tabTags || !panelMovements || !panelTags) return;

  const activate = (which) => {
    const movements = which === "movements";
    tabMovements.classList.toggle("is-active", movements);
    tabTags.classList.toggle("is-active", !movements);
    tabMovements.setAttribute("aria-selected", movements ? "true" : "false");
    tabTags.setAttribute("aria-selected", movements ? "false" : "true");
    tabMovements.tabIndex = movements ? 0 : -1;
    tabTags.tabIndex = movements ? -1 : 0;
    panelMovements.hidden = !movements;
    panelTags.hidden = movements;
  };

  tabMovements.addEventListener("click", () => activate("movements"));
  tabTags.addEventListener("click", () => activate("tags"));

  tabMovements.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowRight" || ev.key === "ArrowDown") {
      ev.preventDefault();
      tabTags.focus();
      activate("tags");
    }
  });
  tabTags.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowLeft" || ev.key === "ArrowUp") {
      ev.preventDefault();
      tabMovements.focus();
      activate("movements");
    }
  });
}

function wireSettingsTabs() {
  const tabs = [
    { key: "profile", tabId: "settings-tab-profile", viewId: "settings-view-profile" },
    { key: "history", tabId: "settings-tab-history", viewId: "settings-view-history" },
    { key: "rhythm", tabId: "settings-tab-rhythm", viewId: "settings-view-rhythm" },
    { key: "library", tabId: "settings-tab-library", viewId: "settings-view-library" },
  ];
  const els = tabs.map((t) => ({
    ...t,
    tab: $(t.tabId),
    view: $(t.viewId),
  }));
  if (els.some((e) => !e.tab || !e.view)) return;

  const activate = (key) => {
    els.forEach(({ key: k, tab, view }) => {
      const on = k === key;
      tab.classList.toggle("is-active", on);
      tab.setAttribute("aria-selected", on ? "true" : "false");
      tab.tabIndex = on ? 0 : -1;
      view.hidden = !on;
    });
  };

  els.forEach(({ key, tab }, i) => {
    tab.addEventListener("click", () => activate(key));
    tab.addEventListener("keydown", (ev) => {
      if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft" && ev.key !== "ArrowDown" && ev.key !== "ArrowUp") {
        return;
      }
      ev.preventDefault();
      const delta = ev.key === "ArrowRight" || ev.key === "ArrowDown" ? 1 : -1;
      const next = (i + delta + els.length) % els.length;
      els[next].tab.focus();
      activate(els[next].key);
    });
  });
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fillExDialogSelects() {
  const discs = bundle.knowledge.disciplines || [];
  const engines = bundle.knowledge.primary_engines || [];
  fillSelect($("ex-discipline"), discs, "");
  fillSelect($("ex-engine"), engines, "");
}

function openExDialog(index) {
  fillExDialogSelects();
  const lib = bundle.knowledge.exercise_library || [];
  $("ex-edit-index").value = String(index);
  if (index < 0) {
    $("ex-dialog-title").textContent = "New exercise";
    $("ex-id").value = "";
    $("ex-name").value = "";
    $("ex-role").value = "main";
    $("ex-mtags").value = "";
    $("ex-etags").value = "";
    $("ex-subgrp").value = "";
    $("ex-loadu").value = "8";
    $("ex-d-sets").value = "";
    $("ex-d-reps").value = "";
    $("ex-d-time").value = "";
    $("ex-d-srec").value = "";
    $("ex-d-notes").value = "";
  } else {
    const ex = lib[index];
    $("ex-dialog-title").textContent = `Edit: ${ex.name}`;
    $("ex-id").value = ex.id;
    $("ex-name").value = ex.name;
    $("ex-discipline").value = ex.discipline_id || "";
    $("ex-role").value = ex.session_role || "main";
    $("ex-engine").value = ex.primary_engine_id || "";
    $("ex-mtags").value = (ex.movement_tags || []).join(", ");
    $("ex-etags").value = (ex.required_equipment_tags || []).join(", ");
    $("ex-subgrp").value = ex.substitution_group || "";
    $("ex-loadu").value = String(ex.estimated_load_units ?? 0);
    const d = ex.dose_template || {};
    $("ex-d-sets").value = d.sets != null ? String(d.sets) : "";
    $("ex-d-reps").value = d.reps != null ? String(d.reps) : "";
    $("ex-d-time").value = d.time_min != null ? String(d.time_min) : "";
    $("ex-d-srec").value = d.sets_recovery != null ? String(d.sets_recovery) : "";
    $("ex-d-notes").value = d.notes || d.recovery_notes || "";
  }
  $("ex-dialog").showModal();
}

function saveExDialog() {
  const idx = Number($("ex-edit-index").value);
  const dose = {};
  const sets = $("ex-d-sets").value.trim();
  const reps = $("ex-d-reps").value.trim();
  const time = $("ex-d-time").value.trim();
  const srec = $("ex-d-srec").value.trim();
  const notes = $("ex-d-notes").value.trim();
  if (sets !== "") dose.sets = Number(sets);
  if (reps !== "") dose.reps = Number(reps);
  if (time !== "") dose.time_min = Number(time);
  if (srec !== "") dose.sets_recovery = Number(srec);
  if (notes !== "") {
    dose.notes = notes;
    dose.recovery_notes = notes;
  }
  const ex = {
    id: $("ex-id").value.trim(),
    name: $("ex-name").value.trim(),
    discipline_id: $("ex-discipline").value,
    session_role: $("ex-role").value,
    primary_engine_id: $("ex-engine").value,
    movement_tags: parseComma($("ex-mtags").value),
    required_equipment_tags: parseComma($("ex-etags").value),
    substitution_group: $("ex-subgrp").value.trim(),
    estimated_load_units: Number($("ex-loadu").value) || 0,
    dose_template: Object.keys(dose).length ? dose : { sets: 3, reps: 10 }
  };
  if (!ex.id || !ex.name) {
    alert("Exercise id and name are required.");
    return;
  }
  const lib = bundle.knowledge.exercise_library;
  if (idx < 0 && lib.some((e) => e.id === ex.id)) {
    alert("An exercise with this id already exists.");
    return;
  }
  if (idx >= 0) lib[idx] = ex;
  else lib.push(ex);
  $("ex-dialog").close();
  renderExerciseTable();
}

function renderProfileFields() {
  const a = bundle.athlete;
  const k = bundle.knowledge;
  $("f-athlete-id").value = a.athlete_id || "";
  $("f-display-name").value = a.display_name || "";
  $("f-goal-date").value = a.goal_date || "";
  $("f-goal-label").value = a.goal_label || "";
  $("f-base-vol").value = String(a.base_macro_weekly_volume ?? "");
  $("f-fatigue").value = String(a.coros_fatigue ?? 0);
  $("f-subjective").value = String(a.subjective_readiness_1_to_5 ?? 4);

  const phases = Object.keys(k.periodization?.periodization_factors || {});
  renderPhaseTags($("f-phase"), phases, a.current_phase || phases[0], {
    name: "settings-phase",
    idPrefix: "f-phase"
  });

  const setups = k.setups || [];
  const discs = (k.disciplines || []).filter((d) => d.id !== "movement_prep");
  fillSelect($("f-pref-setup"), setups, a.preferences?.default_setup_id);
  fillSelect($("f-pref-disc"), discs, a.preferences?.default_discipline_id);
  fillSelect($("f-wd-setup"), setups, a.weekday_default?.default_setup_id);
  fillSelect($("f-wd-disc"), discs, a.weekday_default?.default_discipline_id);

  const fo = k.front_office || {};
  const tiers = fo.target_load_tiers || {};
  $("f-tier-rec").value = String(tiers.recovery_below ?? 52);
  $("f-tier-high").value = String(tiers.high_above ?? 88);
  $("f-tsb-deload").value = String(k.recovery_rules?.tsb_deload_threshold ?? -25);
  $("f-tsb-cap").value = String(
    k.recovery_rules?.tsb_cap_intensity_threshold ?? -15
  );
}

function gatherAllFromDom() {
  readProfileFromDom();
  readEngineFromDom();
  readRhythmFromTable();
  readHistoryFromTable();
  readSetupsFromTable();
  readTagsFromTable();
}

function onSave() {
  try {
    gatherAllFromDom();
    saveAppData(bundle);
  } catch (e) {
    $("settings-error").hidden = false;
    $("settings-error").textContent = e.message || String(e);
  }
}

function onReset() {
  if (!confirm("Discard all local edits and reload bundled JSON?")) return;
  clearStoredAppData();
  location.reload();
}

function onExport() {
  gatherAllFromDom();
  downloadJson("training-bundle.json", {
    athlete: bundle.athlete,
    knowledge: bundle.knowledge
  });
}

function onImport(ev) {
  const file = ev.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const o = JSON.parse(reader.result);
      if (!o.athlete || !o.knowledge) throw new Error("Need athlete and knowledge keys");
      bundle = { athlete: o.athlete, knowledge: o.knowledge };
      saveAppData(bundle);
      location.reload();
    } catch (e) {
      $("settings-error").hidden = false;
      $("settings-error").textContent = e.message || String(e);
    }
  };
  reader.readAsText(file);
  ev.target.value = "";
}

async function init() {
  const loaded = await loadAppData();
  bundle = { athlete: deepClone(loaded.athlete), knowledge: deepClone(loaded.knowledge) };
  bundle.athlete.history = bundle.athlete.history || [];
  bundle.athlete.weekly_rhythm = bundle.athlete.weekly_rhythm || [];
  bundle.knowledge.exercise_library = bundle.knowledge.exercise_library || [];
  bundle.knowledge.setups = bundle.knowledge.setups || [];
  bundle.knowledge.equipment_tags = bundle.knowledge.equipment_tags || [];

  renderProfileFields();
  renderRhythm();
  renderHistory();
  renderSetups();
  renderTags();
  renderExerciseTable();
  renderLibraryTaxonomy();
  wireSettingsTabs();
  wireLibrarySubTabs();

  $("btn-save").addEventListener("click", onSave);
  $("btn-reset").addEventListener("click", onReset);
  $("btn-export").addEventListener("click", onExport);
  $("import-file").addEventListener("change", onImport);

  $("btn-rhythm-add").addEventListener("click", () => {
    bundle.athlete.weekly_rhythm.push({
      weekday: 1,
      setup_id: bundle.knowledge.setups[0]?.id,
      discipline_id: bundle.knowledge.disciplines.find((d) => d.id !== "movement_prep")
        ?.id,
      note: ""
    });
    renderRhythm();
  });

  $("btn-history-add").addEventListener("click", () => {
    bundle.athlete.history.push({ date: "", daily_load: 0, notes: "" });
    renderHistory();
  });

  $("btn-setup-add").addEventListener("click", () => {
    bundle.knowledge.setups.push({
      id: `setup_${Date.now()}`,
      label: "New setup",
      available_equipment_tags: []
    });
    renderSetups();
    renderProfileFields();
    renderRhythm();
  });

  $("btn-tag-add").addEventListener("click", () => {
    bundle.knowledge.equipment_tags.push({
      id: `tag_${Date.now()}`,
      label: "New tag"
    });
    renderTags();
    renderLibraryTaxonomy();
  });

  $("btn-ex-add").addEventListener("click", () => openExDialog(-1));
  $("ex-save").addEventListener("click", saveExDialog);
  $("ex-cancel").addEventListener("click", () => $("ex-dialog").close());
}

init().catch((err) => {
  $("settings-error").hidden = false;
  $("settings-error").textContent = err.message;
});
