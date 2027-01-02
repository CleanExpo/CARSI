/**
 * The subjects the public pages lead with. `tab` is the catalogue tab the link opens
 * (src/lib/catalogue/discipline-param.ts). No IICRC acronym belongs here.
 */
export type Topic = {
  tab: 'Water Damage' | 'Mould' | 'Fire & Smoke' | 'Cleaning' | 'HVAC';
  label: string;
  line: string;
  photo: string;
  focus?: string;
};

const DIR = '/images/courses/';

export const TOPICS: readonly Topic[] = [
  {
    tab: 'Water Damage',
    label: 'Water damage',
    line: 'Extraction, structural drying and moisture readings',
    photo: `${DIR}flood-crew-extraction.webp`,
    focus: '50% 42%',
  },
  {
    tab: 'Mould',
    label: 'Mould remediation',
    line: 'Containment, removal and air quality',
    photo: `${DIR}mould-remediation-level-2.webp`,
  },
  {
    tab: 'Fire & Smoke',
    label: 'Fire and smoke',
    line: 'Soot, smoke and odour control',
    photo: `${DIR}intro-smoke-soot-restoration.webp`,
    focus: '60% 40%',
  },
  {
    tab: 'Cleaning',
    label: 'Carpet and commercial cleaning',
    line: 'Carpet, upholstery and floor care',
    photo: `${DIR}carpet-cleaning-basics.webp`,
    focus: '50% 30%',
  },
  {
    tab: 'HVAC',
    label: 'HVAC systems',
    line: 'How air systems affect drying',
    photo: `${DIR}intro-hvac-drying.webp`,
  },
];
