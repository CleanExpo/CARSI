/**
 * CARSI's voluntary evidence checklist. The web page and the printable PDF
 * (public/downloads/restoration-evidence-checklist.pdf) carry the same words: change both together.
 */
export const EVIDENCE_CHECKLIST_PATH = '/resources/restoration-evidence-checklist';
export const EVIDENCE_CHECKLIST_PDF = '/downloads/restoration-evidence-checklist.pdf';
export const EVIDENCE_ARTICLE_PATH = '/resources/the-record-nobody-calls-a-report';

/** Set both to the day the pages go live. */
export const EVIDENCE_PUBLISHED_ON = '2026-12-25';
export const EVIDENCE_PUBLISHED_LABEL = '25 December 2026';

export interface EvidenceItem {
  title: string;
  record: string;
  question: string;
}

export const EVIDENCE_ITEMS: readonly EvidenceItem[] = [
  {
    title: 'Who, when, where',
    record:
      'Job number, address, date and time on site, name, role and employer of the person inspecting.',
    question: 'Who saw this, when, and who were they working for?',
  },
  {
    title: 'Authority and scope',
    record: 'Who asked for the visit, what they authorised, who may approve more.',
    question: 'What were you asked to do, and by whom?',
  },
  {
    title: 'Reported cause',
    record: 'What you were told, by whom, kept separate from what you saw.',
    question: 'Is this an observation or something you were told?',
  },
  {
    title: 'Safety first',
    record:
      'Electrical, structural, contamination and suspected asbestos hazards, identified before entry or disturbance. Controls, restrictions, specialist checks and who authorised work to go ahead. Finding a hazard is not the same as being qualified to clear it.',
    question: 'What had to be safe before work began, and who said so?',
  },
  {
    title: 'Rooms and materials',
    record: 'Each affected area named the same way every visit, with the material.',
    question: 'Exactly which wall?',
  },
  {
    title: 'What you could not see',
    record: 'Closed cavities, locked rooms, furniture not moved, and why.',
    question: 'What is still unknown?',
  },
  {
    title: 'Readings',
    record:
      'Value, unit or relative scale, meter make, model and last check, mode, depth if it applies, material, exact spot and time. Compare with similar unaffected material, measured the same way. Note any limits. A relative number is not a moisture percentage.',
    question: 'Could someone repeat this reading?',
  },
  {
    title: 'Air conditions',
    record:
      'Temperature (°C) and relative humidity (%), with place and time, in the affected area, an unaffected area and outdoors where practicable. Relative humidity alone can mislead when temperatures differ, so add grams of water per kilogram of dry air when comparing.',
    question: 'What were the drying conditions?',
  },
  {
    title: 'Photos',
    record: 'One wide, one close, with date, room and the reason for the photo. Keep originals.',
    question: 'Where is this, and why was it taken?',
  },
  {
    title: 'Equipment',
    record:
      'Type, number, place, and when it went in, moved, stopped and came out. Why it stayed or was adjusted.',
    question: 'Why was that machine there, for that long?',
  },
  {
    title: 'Decisions and changes',
    record:
      'Each change to the scope: what, why, who approved it, when. Keep make-safe, drying and reinstatement separate.',
    question: 'Who decided this, on what evidence?',
  },
  {
    title: 'Handover',
    record:
      'What was finished, what was not, the drying target and where it came from, final readings at named spots, why drying ended, who takes over, and what the customer was told.',
    question: 'What happens next, and who owns it?',
  },
];

export const BEFORE_YOU_CLOSE: readonly string[] = [
  'Can someone who has never been to the property follow it without ringing the technician?',
  'Is every conclusion next to the observation that supports it?',
  'Is each correction dated, with the original still visible?',
  'Has a named person, with their role, read it and signed off?',
  'Do you know who keeps the file, for how long, and how the customer can ask for a copy?',
];
