import { loadAppData } from "./storage.js";

function formatNavbarDate(d = new Date()) {
  const day = d.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase();
  const month = d.toLocaleDateString("en-US", { month: "short" }).toUpperCase();
  const date = d.getDate();
  return `${day}, ${month} ${date}`;
}

function profileInitials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function firstName(name) {
  const t = String(name || "").trim();
  if (!t) return "Profile";
  return t.split(/\s+/)[0];
}

export async function initNavbar() {
  const dateEl = document.getElementById("app-navbar-date");
  const now = new Date();
  if (dateEl) {
    dateEl.textContent = formatNavbarDate(now);
    dateEl.dateTime = now.toISOString().slice(0, 10);
  }

  const initialsEl = document.getElementById("app-navbar-profile-initials");
  const nameEl = document.getElementById("app-navbar-profile-name");
  if (!initialsEl && !nameEl) return;

  try {
    const { athlete } = await loadAppData();
    const displayName = athlete.display_name?.trim() || "";
    if (initialsEl) initialsEl.textContent = profileInitials(displayName);
    if (nameEl) nameEl.textContent = firstName(displayName);
  } catch {
    if (initialsEl) initialsEl.textContent = "?";
    if (nameEl) nameEl.textContent = "Profile";
  }
}

initNavbar();
