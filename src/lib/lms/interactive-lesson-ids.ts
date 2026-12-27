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
  '59d9c142-f68c-4580-abe9-3dfccf49fd85',
  'cbf32f7c-c3bb-4ec2-947c-7a85111c648f',
  '9d92c2a3-ee94-4e8e-85e2-f4c054741e18',
  'b1a12a20-9ef4-45da-901b-fd0ae8159891',
  'a59a2d4c-a85d-4ffe-896d-4449482b4c86',
  'c90754cc-2d18-4f59-b1ce-842d7f14c4f9',
  '62646200-34d6-45e7-a08b-37186f95494b',
  '24df9705-3597-48af-a4f8-6c9c7586bdba',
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
