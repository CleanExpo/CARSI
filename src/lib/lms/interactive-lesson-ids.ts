/**
 * Lessons that carry an interactive experience. Kept apart from the experiences themselves so the
 * learner page, which only needs the ids, does not download every script and transcript.
 */

/** Catalog lesson id for “Identify the hazards first” (Module 3). */
export const WATER_DAMAGE_HAZARD_LESSON_ID = '51c6821e-1153-4319-a977-a18768e45ac7';

/** Module 3 asbestos lesson — hazard-led practice anchor for fire & smoke fundamentals. */
export const FIRE_SMOKE_ASBESTOS_LESSON_ID = '913c19c7-317d-4888-8228-bc3bacc0eefc';

/** Teaching lessons of "Introduction to Using Personal Protective Equipment", in order. */
export const PPE_LESSON_IDS = [
  '43f53d14-9c32-42aa-836f-f5faf4cf4752',
  '489d8b32-ee41-4279-8e8b-3809a161010b',
  '64e7f3e5-a120-4042-9d59-56e9ea5cec91',
  'a16245d5-df41-4d85-91ba-5ad09cb7cabf',
  '47c68a4c-5488-4d18-8c58-bbe8d46d89e5',
  '7ecbe325-8258-4e04-86a7-bec0edfe5066',
  'c0457674-408f-4594-89d5-8079f2beaffe',
] as const;

/**
 * Lessons whose added video, audio and scenario are switched off. All seven PPE lessons are held
 * until the safety wording in their recordings and scenarios is corrected and reviewed.
 */
export const WATCH_LISTEN_ON_HOLD: ReadonlySet<string> = new Set(PPE_LESSON_IDS);

export const INTERACTIVE_PILOT_LESSON_IDS: ReadonlySet<string> = new Set([
  WATER_DAMAGE_HAZARD_LESSON_ID,
  FIRE_SMOKE_ASBESTOS_LESSON_ID,
  ...PPE_LESSON_IDS.filter((id) => !WATCH_LISTEN_ON_HOLD.has(id)),
]);
