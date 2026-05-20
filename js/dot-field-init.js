import { mountDotField } from "./dot-field.js";

function cssVar(name, fallback) {
  const v = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return v || fallback;
}

const el = document.getElementById("dot-field-bg");
if (el) {
  mountDotField(el, {
    dotRadius: 2.25,
    dotSpacing: 15,
    bulgeStrength: 67,
    glowRadius: 160,
    sparkle: false,
    waveAmplitude: 0,
    gradientFrom: cssVar("--dot-field-gradient-from", "rgba(255, 77, 0, 0.22)"),
    gradientTo: cssVar("--dot-field-gradient-to", "rgba(114, 114, 114, 0.15)"),
    glowColor: cssVar("--dot-field-glow", "rgba(38, 38, 38, 0.22)"),
  });
}
