// Lanterndeep tuning: difficulties, palette, and layout numbers in one place.

export const VIEW = {
  width: 1280,
  height: 720,
  mazeX: 24,
  mazeY: 24,
  mazeW: 856,
  mazeH: 672,
  panelX: 904,
  panelW: 352,
  cell: 48,
};

export const DIFFICULTIES = [
  {
    id: 'novice',
    label: 'Novice Drift',
    blurb: 'A gentle 21 x 15 maze, 2 wisps',
    cols: 21,
    rows: 15,
    wisps: 2,
    gems: 14,
    loops: 10,
    parSeconds: 150,
  },
  {
    id: 'keeper',
    label: 'Keeper\u2019s Run',
    blurb: 'The classic 31 x 21 maze, 3 wisps',
    cols: 31,
    rows: 21,
    wisps: 3,
    gems: 22,
    loops: 18,
    parSeconds: 270,
  },
  {
    id: 'deep',
    label: 'The Deep Below',
    blurb: 'A sprawling 41 x 27 maze, 5 wisps',
    cols: 41,
    rows: 27,
    wisps: 5,
    gems: 32,
    loops: 30,
    parSeconds: 430,
  },
];

export const RULES = {
  sunKeysNeeded: 3,
  playerCellsPerSecond: 5.4,
  wispCellsPerSecond: 2.35,
  lanternRadiusCells: 5.6,
  chartRadiusCells: 3,
  wispPenaltySeconds: 5,
  hintPenaltySeconds: 3,
  hintSecondsShown: 4.5,
  gemSecondsBack: 1,
  portalCooldownSeconds: 1.2,
};

export const PALETTE = {
  ink: '#070b18',
  panel: '#101936',
  panelEdge: '#2b3a6e',
  parchment: '#f3e9cf',
  parchmentDim: '#c9b98d',
  gold: '#ffc75f',
  goldBright: '#ffe3a1',
  teal: '#40e0d0',
  tealDeep: '#147d78',
  rose: '#ff7d9c',
  violet: '#9a7bff',
  wallTop: '#5066ad',
  wallFace: '#34477e',
  wallShade: '#22315e',
  floorA: '#1d2a5e',
  floorB: '#192550',
  floorSeen: '#27397a',
  danger: '#ff5d73',
};

export const KEY_GLYPHS = ['\u2600', '\u263d', '\u2605'];
export const KEY_NAMES = ['Sun Key', 'Moon Key', 'Star Key'];

export function difficultyById(id) {
  return DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[1];
}

export function formatClock(totalSeconds) {
  const safe = Math.max(0, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths}`;
}

export function formatClockShort(totalSeconds) {
  const safe = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
