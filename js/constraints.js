/**
 * Cross-reference exercise_library vs active setup (available equipment tags).
 */

export function exerciseFitsSetup(exercise, availableTags) {
  const needed = exercise.required_equipment_tags || [];
  return needed.every((tag) => availableTags.includes(tag));
}

export function filterExercisesForSetup(exercises, setup) {
  const tags = setup.available_equipment_tags || [];
  return exercises.filter((ex) => exerciseFitsSetup(ex, tags));
}

/** Sorted tag list for stable comparison across exercises */
export function equipmentTagSignature(exercise) {
  return [...(exercise.required_equipment_tags || [])].sort().join("|");
}

/**
 * Pick functional equivalent: first library exercise matching substitution_group
 * that fits setup and is not the same id.
 */
export function findSubstitution(
  exerciseId,
  exerciseLibrary,
  setup,
  allExercisesFallback
) {
  const ex = exerciseLibrary.find((e) => e.id === exerciseId);
  if (!ex) return null;
  const candidates = exerciseLibrary.filter(
    (e) =>
      e.id !== ex.id &&
      e.substitution_group === ex.substitution_group &&
      exerciseFitsSetup(e, setup.available_equipment_tags || [])
  );
  if (candidates.length) return candidates[0];
  const sameEngine = allExercisesFallback.filter(
    (e) =>
      e.id !== ex.id &&
      e.primary_engine_id === ex.primary_engine_id &&
      exerciseFitsSetup(e, setup.available_equipment_tags || [])
  );
  return sameEngine[0] ?? null;
}
