/**
 * Tag-style single-select radios (phase keys, or id + label options).
 * Shared by session check-in and settings.
 */

export function formatPhaseTagLabel(key) {
  if (!key) return "";
  return key.charAt(0).toUpperCase() + key.slice(1);
}

function safeIdSegment(key) {
  return String(key).replace(/[^a-zA-Z0-9_-]/g, "_");
}

/** @param {HTMLElement | null} container */
export function getTagGroupValue(container) {
  if (!container) return "";
  const c = container.querySelector("input[type=radio]:checked");
  return c ? c.value : "";
}

/** @deprecated alias — same as getTagGroupValue */
export const getPhaseTagsValue = getTagGroupValue;

/** @param {HTMLElement | null} container */
export function setTagGroupValue(container, id) {
  if (!container || id == null || id === "") return;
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
 * @param {HTMLElement | null} container
 * @param {string[]} keys
 * @param {string} selectedKey
 * @param {{ name: string; idPrefix: string }} opts
 */
export function renderPhaseTags(container, keys, selectedKey, opts) {
  renderOptionTags(
    container,
    keys.map((k) => ({ id: k, label: formatPhaseTagLabel(k) })),
    selectedKey,
    { ...opts, required: false }
  );
}
