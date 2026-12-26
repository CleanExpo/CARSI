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

/** Teaching lessons of "Introduction to Water Damage Restoration", in order. */
export const WATER_INTRO_LESSON_IDS = [
  '64010585-b3d5-4ab3-8bb6-c6f194991229',
  '395979e4-e148-4814-a1df-bc6cd7a60727',
  '9ef0fdab-5af0-43bd-9d13-8a29a082fe5e',
  '8614b0a7-4470-4dfd-bd9d-0c7818734019',
  '18e7f4c9-fa56-42dc-9c05-b4a4a451cada',
  '28e6047d-576e-40d1-ae51-258388733f0f',
  '35fc80ea-db45-4c7a-b3b8-08c80ae4595d',
  'cac28588-d23e-4904-95e6-b397227b7dbb',
] as const;

/**
 * Lessons whose added video, audio and scenario are switched off, for example while a recording
 * is corrected. Add a lesson id here to hide all three without a new recording. None are held.
 */
export const WATCH_LISTEN_ON_HOLD: ReadonlySet<string> = new Set<string>();

export const INTERACTIVE_PILOT_LESSON_IDS: ReadonlySet<string> = new Set([
  WATER_DAMAGE_HAZARD_LESSON_ID,
  FIRE_SMOKE_ASBESTOS_LESSON_ID,
  ...[...PPE_LESSON_IDS, ...WATER_INTRO_LESSON_IDS].filter((id) => !WATCH_LISTEN_ON_HOLD.has(id)),
]);
