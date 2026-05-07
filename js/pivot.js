/**
 * Mid-session pivot: alternatives sharing primary_engine_id, respecting setup.
 */

import { exerciseFitsSetup, equipmentTagSignature } from "./constraints.js";

export function listPivotAlternatives(exercise, exerciseLibrary, setup) {
  const tags = setup.available_equipment_tags || [];
  return exerciseLibrary.filter(
    (e) =>
      e.id !== exercise.id &&
      e.primary_engine_id === exercise.primary_engine_id &&
      exerciseFitsSetup(e, tags)
  );
}

/**
 * Same physiological target (primary_engine) but different equipment tag set.
 */
export function listPivotAlternativesDifferentEquipment(
  exercise,
  exerciseLibrary,
  setup
) {
  const sig = equipmentTagSignature(exercise);
  return listPivotAlternatives(exercise, exerciseLibrary, setup).filter(
    (e) => equipmentTagSignature(e) !== sig
  );
}
