/**
 * Load JSON knowledge and athlete state (expand by editing files under /data).
 */
export async function loadJson(path) {
  const res = await fetch(path, { cache: "no-store" });
  if (!res.ok) throw new Error(`Failed to load ${path}: ${res.status}`);
  return res.json();
}
