// Core pitch geometry, match settings, physics constants, tactical formations, and original clubs.

export const PITCH = {
  width: 1120,
  height: 672,
  marginX: 268,
  marginY: 124,
  goalWidth: 172,
  goalDepth: 52,
  goalHeight: 64,
  penaltyAreaWidth: 186,
  penaltyAreaHeight: 356,
  goalAreaWidth: 68,
  goalAreaHeight: 224,
  centerCircleRadius: 88,
  penaltySpotDist: 128,
  cornerArcRadius: 24,
};

export const WORLD = {
  width: PITCH.width + PITCH.marginX * 2,
  height: PITCH.height + PITCH.marginY * 2,
  left: PITCH.marginX,
  right: PITCH.marginX + PITCH.width,
  top: PITCH.marginY,
  bottom: PITCH.marginY + PITCH.height,
  centerX: PITCH.marginX + PITCH.width * 0.5,
  centerY: PITCH.marginY + PITCH.height * 0.5,
  goalTop: PITCH.marginY + (PITCH.height - PITCH.goalWidth) * 0.5,
  goalBottom: PITCH.marginY + (PITCH.height + PITCH.goalWidth) * 0.5,
};

export const PHYSICS = {
  fixedDt: 1 / 60,
  gravity: 560,
  ballRadius: 8.5,
  playerRadius: 15.5,
  turfDrag: 0.985,
  airDrag: 0.9965,
  bounceRestitution: 0.62,
  magnusFactor: 0.36,
  postRadius: 4.5,
  dribbleOffset: 19,
  maxShotSpeed: 790,
  minShotSpeed: 410,
  maxShotLoft: 205,
  passBaseSpeed: 430,
  passMaxSpeed: 620,
  loftCrossSpeed: 460,
  loftCrossVz: 255,
  baseRunSpeed: 192,
  sprintMultiplier: 1.38,
  dribbleSpeedFactor: 0.87,
  tiredSpeedFactor: 0.72,
  staminaDrainSprint: 26,
  staminaDrainDribbleSprint: 32,
  staminaDrainPress: 22,
  staminaRegenWalk: 14,
  staminaRegenIdle: 21,
  tackleCooldown: 0.62,
  tackleDuration: 0.24,
  tackleReach: 34,
};

export const FORMATIONS = {
  diamond: {
    id: 'diamond',
    label: '2-2-1 Diamond',
    anchors: [
      { role: 'GK', x: 0.045, y: 0.5 },
      { role: 'LB', x: 0.23, y: 0.25 },
      { role: 'RB', x: 0.23, y: 0.75 },
      { role: 'CM', x: 0.43, y: 0.34 },
      { role: 'CAM', x: 0.48, y: 0.66 },
      { role: 'ST', x: 0.68, y: 0.5 },
    ],
  },
  press: {
    id: 'press',
    label: '1-3-1 Press',
    anchors: [
      { role: 'GK', x: 0.045, y: 0.5 },
      { role: 'CB', x: 0.21, y: 0.5 },
      { role: 'LW', x: 0.45, y: 0.19 },
      { role: 'CM', x: 0.41, y: 0.5 },
      { role: 'RW', x: 0.45, y: 0.81 },
      { role: 'ST', x: 0.71, y: 0.5 },
    ],
  },
  counter: {
    id: 'counter',
    label: '3-1-1 Counter',
    anchors: [
      { role: 'GK', x: 0.045, y: 0.5 },
      { role: 'LB', x: 0.24, y: 0.22 },
      { role: 'CB', x: 0.19, y: 0.5 },
      { role: 'RB', x: 0.24, y: 0.78 },
      { role: 'CM', x: 0.43, y: 0.5 },
      { role: 'ST', x: 0.69, y: 0.5 },
    ],
  },
};

export const MENTALITIES = {
  compact: {
    id: 'compact',
    label: 'COMPACT BLOCK',
    attackShift: -0.06,
    pressDist: 145,
    lineHeight: -0.07,
  },
  balanced: {
    id: 'balanced',
    label: 'BALANCED',
    attackShift: 0.02,
    pressDist: 205,
    lineHeight: 0.0,
  },
  highPress: {
    id: 'highPress',
    label: 'HIGH PRESS',
    attackShift: 0.1,
    pressDist: 280,
    lineHeight: 0.08,
  },
};

export const DIFFICULTIES = {
  club: { id: 'club', label: 'Club', reaction: 0.34, passSkill: 0.72, shotSkill: 0.68, gkReflex: 0.68 },
  pro: { id: 'pro', label: 'Pro', reaction: 0.2, passSkill: 0.85, shotSkill: 0.82, gkReflex: 0.84 },
  elite: { id: 'elite', label: 'Elite', reaction: 0.12, passSkill: 0.94, shotSkill: 0.92, gkReflex: 0.94 },
};

export const DURATIONS = [
  { id: 90, label: '90s Blitz' },
  { id: 120, label: '2m Standard' },
  { id: 180, label: '3m Classic' },
];

export const CLUBS = [
  {
    id: 'solaris',
    name: 'Solaris FC',
    code: 'SOL',
    style: 'Fluid Possession · Rising Curlers',
    primary: '#f5b700',
    secondary: '#0b1d3a',
    shorts: '#0b1d3a',
    accent: '#fff4c4',
    gkColor: '#06b6d4',
    pattern: 'sash',
    roster: [
      { num: 1, name: 'E. Lindholm', role: 'GK', pace: 0.95, skill: 0.92 },
      { num: 4, name: 'M. Okafor', role: 'DEF', pace: 0.98, skill: 0.86 },
      { num: 5, name: 'D. Alverez', role: 'DEF', pace: 0.97, skill: 0.88 },
      { num: 8, name: 'T. Takahashi', role: 'MID', pace: 1.03, skill: 0.96 },
      { num: 10, name: 'R. Moreau', role: 'MID', pace: 1.02, skill: 0.98 },
      { num: 9, name: 'V. Kovac', role: 'ST', pace: 1.06, skill: 0.97 },
    ],
  },
  {
    id: 'crimson',
    name: 'Crimson Vale',
    code: 'CRV',
    style: 'High Tempo · Direct Vertical Press',
    primary: '#dc2638',
    secondary: '#fff5e6',
    shorts: '#1c1917',
    accent: '#fecaca',
    gkColor: '#84cc16',
    pattern: 'stripes',
    roster: [
      { num: 1, name: 'H. Navarro', role: 'GK', pace: 0.95, skill: 0.91 },
      { num: 3, name: 'K. Mensah', role: 'DEF', pace: 1.01, skill: 0.85 },
      { num: 6, name: 'L. Novak', role: 'DEF', pace: 0.96, skill: 0.89 },
      { num: 7, name: 'S. Bellini', role: 'MID', pace: 1.05, skill: 0.92 },
      { num: 11, name: 'A. Diallo', role: 'MID', pace: 1.04, skill: 0.91 },
      { num: 19, name: 'C. Duarte', role: 'ST', pace: 1.05, skill: 0.95 },
    ],
  },
  {
    id: 'cobalt',
    name: 'Cobalt Harbor',
    code: 'CBH',
    style: 'Wing Switches · Clinical Counters',
    primary: '#1d6eff',
    secondary: '#e6f0ff',
    shorts: '#0c234d',
    accent: '#93c5fd',
    gkColor: '#f97316',
    pattern: 'hoops',
    roster: [
      { num: 1, name: 'N. Sorensen', role: 'GK', pace: 0.94, skill: 0.93 },
      { num: 2, name: 'P. Ferreira', role: 'DEF', pace: 1.0, skill: 0.88 },
      { num: 5, name: 'G. Petrov', role: 'DEF', pace: 0.96, skill: 0.9 },
      { num: 8, name: 'J. Morales', role: 'MID', pace: 1.02, skill: 0.95 },
      { num: 14, name: 'Y. Sato', role: 'MID', pace: 1.05, skill: 0.93 },
      { num: 9, name: 'O. Gallagher', role: 'ST', pace: 1.04, skill: 0.94 },
    ],
  },
  {
    id: 'verdant',
    name: 'Verdant Athletic',
    code: 'VRD',
    style: 'Compact Shape · Relentless Stamina',
    primary: '#10b981',
    secondary: '#111827',
    shorts: '#0f172a',
    accent: '#a7f3d0',
    gkColor: '#a855f7',
    pattern: 'halves',
    roster: [
      { num: 1, name: 'B. Varga', role: 'GK', pace: 0.94, skill: 0.92 },
      { num: 4, name: 'I. Demir', role: 'DEF', pace: 0.98, skill: 0.9 },
      { num: 6, name: 'F. Costa', role: 'DEF', pace: 0.99, skill: 0.89 },
      { num: 10, name: 'M. Haddad', role: 'MID', pace: 1.02, skill: 0.94 },
      { num: 17, name: 'E. Nilsson', role: 'MID', pace: 1.03, skill: 0.92 },
      { num: 9, name: 'K. Boateng', role: 'ST', pace: 1.06, skill: 0.95 },
    ],
  },
];

export function getClubById(id) {
  return CLUBS.find((club) => club.id === id) ?? CLUBS[0];
}
