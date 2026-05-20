/**
 * Tag-style single-select radios (phase keys, or id + label options).
 * Shared by session check-in and settings.
 */

export function formatPhaseTagLabel(key) {
  if (!key) return "";
  return String(key)
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

function safeIdSegment(key) {
  return String(key).replace(/[^a-zA-Z0-9_-]/g, "_");
}

/** @param {HTMLElement | null} container */
export function getTagGroupValue(container) {
  if (!container) return "";
  if (container instanceof HTMLSelectElement) {
    return container.value || "";
  }
  const c = container.querySelector("input[type=radio]:checked");
  return c ? c.value : "";
}

/** @deprecated alias — same as getTagGroupValue */
export const getPhaseTagsValue = getTagGroupValue;

/** @param {HTMLElement | null} container */
export function setTagGroupValue(container, id) {
  if (!container || id == null || id === "") return;
  if (container instanceof HTMLSelectElement) {
    const v = String(id);
    if ([...container.options].some((o) => o.value === v)) {
      container.value = v;
    }
    return;
  }
  const input = container.querySelector(
    `input[type=radio][value="${CSS.escape(String(id))}"]`
  );
  if (input) input.checked = true;
}

/** @deprecated alias */
export const setPhaseTagsValue = setTagGroupValue;

/**
 * @param {HTMLElement | null} container
 * @param {{ id: string; label: string }[]} items
 * @param {string} selectedId
 * @param {{ name: string; idPrefix: string; required?: boolean }} opts
 */
export function renderOptionTags(container, items, selectedId, opts) {
  const { name, idPrefix, required = false } = opts;
  if (!container) return;
  container.innerHTML = "";
  const ids = items.map((i) => String(i.id));
  const sid = selectedId != null ? String(selectedId) : "";
  const chosen = ids.includes(sid) ? sid : ids[0] || "";
  items.forEach((item, index) => {
    const id = String(item.id);
    const rid = `${idPrefix}--${safeIdSegment(id)}`;
    const wrap = document.createElement("div");
    wrap.className = "phase-tag";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = name;
    input.value = id;
    input.id = rid;
    input.className = "phase-tag-input visually-hidden";
    if (required && index === 0) input.required = true;
    if (id === chosen) input.checked = true;
    const label = document.createElement("label");
    label.className = "phase-tag-label";
    label.htmlFor = rid;
    label.textContent = item.label;
    wrap.appendChild(input);
    wrap.appendChild(label);
    container.appendChild(wrap);
  });
}

/**
 * Horizontal segmented phase control (session check-in).
 * @param {HTMLElement | null} container
 * @param {string[]} keys
 * @param {string} selectedKey
 * @param {{ name?: string; idPrefix?: string }} opts
 */
export function renderPhaseSegmented(container, keys, selectedKey, opts = {}) {
  const { name = "session-phase", idPrefix = "phase-select" } = opts;
  if (!container) return;

  container.innerHTML = "";
  container.classList.add("phase-segmented");

  const track = document.createElement("div");
  track.className = "phase-segmented__track";

  const ids = keys.map((k) => String(k));
  const sid = selectedKey != null ? String(selectedKey) : "";
  const chosen = ids.includes(sid) ? sid : ids[0] || "";

  keys.forEach((key, index) => {
    const id = String(key);
    const rid = `${idPrefix}--${safeIdSegment(id)}`;
    const wrap = document.createElement("div");
    wrap.className = "phase-segment";

    const input = document.createElement("input");
    input.type = "radio";
    input.name = name;
    input.value = id;
    input.id = rid;
    input.className = "phase-segment-input visually-hidden";
    if (index === 0) input.required = true;
    if (id === chosen) input.checked = true;

    const label = document.createElement("label");
    label.className = "phase-segment-label";
    label.htmlFor = rid;
    label.textContent = formatPhaseTagLabel(key);

    wrap.appendChild(input);
    wrap.appendChild(label);
    track.appendChild(wrap);
  });

  container.appendChild(track);
}

/**
 * @param {HTMLSelectElement | null} container
 * @param {string[]} keys
 * @param {string} selectedKey
 * @param {{ name?: string; idPrefix?: string }} opts
 */
export function renderPhaseTags(container, keys, selectedKey, opts) {
  if (!container || !(container instanceof HTMLSelectElement)) return;
  const ids = keys.map((k) => String(k));
  const sid = selectedKey != null ? String(selectedKey) : "";
  const chosen = ids.includes(sid) ? sid : ids[0] || "";
  container.innerHTML = "";
  keys.forEach((key) => {
    const opt = document.createElement("option");
    const id = String(key);
    opt.value = id;
    opt.textContent = formatPhaseTagLabel(key);
    container.appendChild(opt);
  });
  if (chosen) container.value = chosen;
  if (opts?.name) container.setAttribute("name", opts.name);
}
