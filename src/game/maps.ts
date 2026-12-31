import { CustomMapData, DialogueLine, MapAtmosphere, MapTheme, TileKind } from './types';

export const THEME_ATMOSPHERE: Record<MapTheme, MapAtmosphere> = {
  trench: {
    skyColor: '#9aa4a6',
    fogColor: '#8d9799',
    fogDensity: 0.018,
    ambientSky: '#d4dde0',
    ambientGround: '#5d5649',
    keyColor: '#f0f3ef',
    keyIntensity: 1.55,
    lampColor: '#f0b86c',
    accentColor: '#7a8a6e',
    indoor: false,
    ceilingHeight: 0,
    weather: 'ash',
  },
  town: {
    skyColor: '#adb6bd',
    fogColor: '#9fa9b0',
    fogDensity: 0.02,
    ambientSky: '#e0e8ed',
    ambientGround: '#5e6266',
    keyColor: '#f4f7f9',
    keyIntensity: 1.6,
    lampColor: '#f5be73',
    accentColor: '#8d9ba4',
    indoor: false,
    ceilingHeight: 0,
    weather: 'drizzle',
  },
  bunker: {
    skyColor: '#4c5654',
    fogColor: '#566260',
    fogDensity: 0.024,
    ambientSky: '#a8bbb4',
    ambientGround: '#3d4542',
    keyColor: '#dbe8e2',
    keyIntensity: 1.25,
    lampColor: '#e06448',
    accentColor: '#69857a',
    indoor: true,
    ceilingHeight: 5.2,
    weather: 'spores',
  },
};

const CHAR_TO_TILE: Record<string, TileKind> = {
  '.': 'empty',
  '#': 'wall',
  'B': 'building',
  'c': 'cover',
  'k': 'crate',
  'p': 'pillar',
  'w': 'wire',
  'l': 'light',
  's': 'spawn',
  'e': 'enemy',
  'o': 'objective',
};

function parseGrid(rows: string[], size: number): TileKind[] {
  const grid: TileKind[] = new Array(size * size).fill('empty');
  for (let z = 0; z < size; z++) {
    const row = rows[z] ?? '';
    for (let x = 0; x < size; x++) {
      const ch = row[x] ?? '.';
      grid[z * size + x] = CHAR_TO_TILE[ch] ?? 'empty';
    }
  }
  return grid;
}

// 24x24 Trench: Zigzag earthen lines, no-man's-land with craters/wire/sandbags, bunker dugouts
const TRENCH_ROWS = [
  '########################',
  '#s..l..c.....w...e..l.s#',
  '#...##...k...w..##.....#',
  '#.c.##.l..c..w..##.c.e.#',
  '#...##....p..w..##.....#',
  '#k..c...www..w...c...k.#',
  '#..###..c.l..c..###....#',
  '#...#..e...k...e.#..p..#',
  '#s..#..w..###..w.#..l.s#',
  '#.c...ww...o...ww...c..#',
  '#...p.l..c...c..l.p....#',
  '#.k...c...k.k...c...k..#',
  '#..w..#..l...l..#..w...#',
  '#..w..#...###...#..w.e.#',
  '#..c..k...e.e...k..c...#',
  '#p...l..www.www..l...p.#',
  '#..##..c...o...c..##...#',
  '#..##.k..l...l..k.##.c.#',
  '#e...w..c..p..c..w...k.#',
  '#.l..w....###....w..l..#',
  '#..c..k.e..c..e.k..c...#',
  '#..#..l...www...l..#...#',
  '#s....c..k...k..c....s.#',
  '########################',
];

// 24x24 Abandoned Town: Silent Hill fog-choked village with main avenue, derelict buildings, plaza & church ruin
const TOWN_ROWS = [
  'BBBBBBBBBBBBBBBBBBBBBBBB',
  'Bs..l..c...BB...c..l..sB',
  'B..BBB.....BB.....BBB..B',
  'B..B.B..k..ll..k..B.B..B',
  'B..B....p......p....B..B',
  'B..c..l...e..e...l..c..B',
  'B......w..####..w......B',
  'B.BB...w..B..B..w...BB.B',
  'B.BB.e.l..B.oB..l.e.BB.B',
  'B.k.......#..#.......k.B',
  'Bs...p..c......c..p...sB',
  'B..l...k...ll...k...l..B',
  'B..BBB..c..p...c..BBB..B',
  'B..B.B..e..w...e..B.B..B',
  'B..B.B..l..w..l...B.B..B',
  'B..c...w...o...w....c..B',
  'B...p..w..k..k..w..p...B',
  'B.BB...c...ll...c...BB.B',
  'B.BB.l..BBB..BBB..l.BB.B',
  'B.e..k..B.o..e.B..k..e.B',
  'B..c....B..c...B....c..B',
  'B...p.l....k.....l.p...B',
  'Bs..c....k....k....c..sB',
  'BBBBBBBBBBBBBBBBBBBBBBBB',
];

// 24x24 Bunker: Resident Evil subterranean reinforced corridors, blast pillars, generator room, emergency lamps
const BUNKER_ROWS = [
  '########################',
  '#s..l..#...e...#..l...s#',
  '#..k...#..c.c..#...k...#',
  '#...p..#..l.l..#..p..e.#',
  '#..##..#...k...#..##...#',
  '#...#..##..c..##..#....#',
  '#l..#...#..l..#...#..l.#',
  '#..c....p..e..p....c...#',
  '####..#####..#####..####',
  '#s.#..l...k..k...l..#.s#',
  '#..#..c..p.##.p..c..#..#',
  '#..l..e..#o..o#..e..l..#',
  '#..#..c..p.##.p..c..#..#',
  '#..#..l...k..k...l..#..#',
  '####..#####..#####..####',
  '#e.c...p...l...p...c.e.#',
  '#l..#..#..c..c..#..#..l#',
  '#..##..#...k....#..##..#',
  '#...k..##..p...##..k...#',
  '#..p...#..l.e...#...p..#',
  '#...c..#...c....#..c...#',
  '#..#..l..k....k..l..#..#',
  '#s....#..c.l..c..#....s#',
  '########################',
];

export const BUILT_IN_MAPS: CustomMapData[] = [
  {
    id: 'trench',
    name: 'Trench',
    author: 'Command',
    theme: 'trench',
    brief: 'Rain-soaked zigzag earthworks beneath an ash-heavy sky. Clear the relay trenches across no-man’s-land.',
    size: 24,
    cellSize: 3.2,
    fogDensity: 0.018,
    grid: parseGrid(TRENCH_ROWS, 24),
    builtIn: true,
  },
  {
    id: 'town',
    name: 'Abandoned Town',
    author: 'Command',
    theme: 'town',
    brief: 'A fog-choked border settlement cut off from radio contact. Secure the courtyard transmitters.',
    size: 24,
    cellSize: 3.4,
    fogDensity: 0.02,
    grid: parseGrid(TOWN_ROWS, 24),
    builtIn: true,
  },
  {
    id: 'bunker',
    name: 'Bunker',
    author: 'Command',
    theme: 'bunker',
    brief: 'Sub-level concrete installation running on dying emergency power. Disable both inner blast locks.',
    size: 24,
    cellSize: 3.0,
    fogDensity: 0.024,
    grid: parseGrid(BUNKER_ROWS, 24),
    builtIn: true,
  },
];

export interface CampaignMissionDef {
  id: number;
  operation: string;
  mapId: string;
  title: string;
  objectiveLabel: string;
  waves: number;
  enemiesPerWave: number;
  hasHeavy: boolean;
  introDialogue: DialogueLine[];
  midDialogue: DialogueLine[];
  outroDialogue: DialogueLine[];
}

const MISSION_SPECS: Array<{ op: string; mapId: string; name: string; obj: string }> = [
  // Operation I: Iron Horizon (Missions 1–10)
  { op: 'Op I: Iron Horizon', mapId: 'trench', name: 'Mud & Static', obj: 'Secure mortar relays and clear the trench' },
  { op: 'Op I: Iron Horizon', mapId: 'trench', name: 'Broken Wire', obj: 'Breach outer barricades and silence patrols' },
  { op: 'Op I: Iron Horizon', mapId: 'town', name: 'Dead Radio', obj: 'Recover 3 field radios in the town square' },
  { op: 'Op I: Iron Horizon', mapId: 'trench', name: 'Gray Ridge', obj: 'Hold the ridge duckboards under fire' },
  { op: 'Op I: Iron Horizon', mapId: 'town', name: 'Silent Avenue', obj: 'Clear snipers overlooking the main road' },
  { op: 'Op I: Iron Horizon', mapId: 'bunker', name: 'Sub-Level Four', obj: 'Disable both inner bunker blast locks' },
  { op: 'Op I: Iron Horizon', mapId: 'trench', name: 'Ashen Crossing', obj: 'Cross no-man’s-land and seize relays' },
  { op: 'Op I: Iron Horizon', mapId: 'town', name: 'Empty Parish', obj: 'Secure the church ruin transmitters' },
  { op: 'Op I: Iron Horizon', mapId: 'bunker', name: 'Rust Corridor', obj: 'Sweep generator hall and cut lock relays' },
  { op: 'Op I: Iron Horizon', mapId: 'bunker', name: 'Signal Zero', obj: 'Eliminate the sector jammer commander' },

  // Operation II: Pale Fog (Missions 11–20)
  { op: 'Op II: Pale Fog', mapId: 'town', name: 'Cold Asphalt', obj: 'Intercept enemy courier transmitters' },
  { op: 'Op II: Pale Fog', mapId: 'trench', name: 'Shell Crater', obj: 'Repel trench counterattack from the east' },
  { op: 'Op II: Pale Fog', mapId: 'town', name: 'Boarded Row', obj: 'Clear ambush squads between apartments' },
  { op: 'Op II: Pale Fog', mapId: 'bunker', name: 'Vault Seven', obj: 'Shut down auxiliary power consoles' },
  { op: 'Op II: Pale Fog', mapId: 'trench', name: 'Timber Line', obj: 'Secure forward listening posts' },
  { op: 'Op II: Pale Fog', mapId: 'town', name: 'Fog Line', obj: 'Hold the intersection radios under siege' },
  { op: 'Op II: Pale Fog', mapId: 'bunker', name: 'Concrete Drift', obj: 'Neutralize guards in the loading bay' },
  { op: 'Op II: Pale Fog', mapId: 'trench', name: 'Zero Visibility', obj: 'Sweep flank trenches with suppressed fire' },
  { op: 'Op II: Pale Fog', mapId: 'town', name: 'Rusted Sedan', obj: 'Eliminate armored recon teams' },
  { op: 'Op II: Pale Fog', mapId: 'bunker', name: 'Deep Lock', obj: 'Break the bunker captain’s command ring' },

  // Operation III: Hollow Echo (Missions 21–30)
  { op: 'Op III: Hollow Echo', mapId: 'trench', name: 'Northern Ditch', obj: 'Disrupt enemy mortar calibration' },
  { op: 'Op III: Hollow Echo', mapId: 'bunker', name: 'Siren Hall', obj: 'Restore radio uplink inside Sub-Level Two' },
  { op: 'Op III: Hollow Echo', mapId: 'town', name: 'Market Ghost', obj: 'Secure all courtyard signal boxes' },
  { op: 'Op III: Hollow Echo', mapId: 'trench', name: 'Barbed Perimeter', obj: 'Push through fortified wire lanes' },
  { op: 'Op III: Hollow Echo', mapId: 'bunker', name: 'Fuel Depot', obj: 'Clear heavy patrols guarding lock terminals' },
  { op: 'Op III: Hollow Echo', mapId: 'town', name: 'Ash Street', obj: 'Hunt down retreating radio officers' },
  { op: 'Op III: Hollow Echo', mapId: 'trench', name: 'Overcast Push', obj: 'Secure central bunker dugout relays' },
  { op: 'Op III: Hollow Echo', mapId: 'bunker', name: 'Flooded Pipe', obj: 'Eliminate garrison inside west corridor' },
  { op: 'Op III: Hollow Echo', mapId: 'town', name: 'Clocktower Fog', obj: 'Seize three high-value village relays' },
  { op: 'Op III: Hollow Echo', mapId: 'trench', name: 'Last Parapet', obj: 'Defeat the Trench Warden assault team' },

  // Operation IV: Shadow Protocol (Missions 31–40)
  { op: 'Op IV: Shadow Protocol', mapId: 'bunker', name: 'Silent Entry', obj: 'Infiltrate inner security checkpoints' },
  { op: 'Op IV: Shadow Protocol', mapId: 'town', name: 'Severed Wire', obj: 'Cut enemy supply relays in the square' },
  { op: 'Op IV: Shadow Protocol', mapId: 'trench', name: 'Red Horizon', obj: 'Break the reinforced eastern trench line' },
  { op: 'Op IV: Shadow Protocol', mapId: 'bunker', name: 'Core Access', obj: 'Disable final blast door controls' },
  { op: 'Op IV: Shadow Protocol', mapId: 'town', name: 'Ghost Garrison', obj: 'Clear elite squads across the town' },
  { op: 'Op IV: Shadow Protocol', mapId: 'trench', name: 'Deadfall', obj: 'Hold relay positions through three waves' },
  { op: 'Op IV: Shadow Protocol', mapId: 'bunker', name: 'Iron Chamber', obj: 'Neutralize bunker rapid-response teams' },
  { op: 'Op IV: Shadow Protocol', mapId: 'town', name: 'Clouded Sky', obj: 'Recover black-box command transmitters' },
  { op: 'Op IV: Shadow Protocol', mapId: 'trench', name: 'Breach Protocol', obj: 'Eliminate final outer defense brigade' },
  { op: 'Op IV: Shadow Protocol', mapId: 'bunker', name: 'Shadow Protocol', obj: 'End the directive & eliminate the Commander' },
];

const INTRO_TEMPLATES = [
  (n: string, map: string) => `Delta Lead, ${n} is active in ${map}. Cloud cover is thick—use your suppressor.`,
  (n: string, map: string) => `Shadow Protocol live. Move through ${map} and execute objective ${n}.`,
  (n: string, map: string) => `Vance, hostiles are digging into ${map}. Clear every lane and finish ${n}.`,
  (n: string, map: string) => `Radio intercept confirms enemy presence at ${map}. Begin ${n} now.`,
];

const MID_TEMPLATES = [
  'Relay secured. Hostile reinforcements moving through the cloud haze!',
  'First checkpoint cleared—keep using that scope on long sightlines.',
  'Movement detected across the courtyard. Stay suppressed and advance.',
  'Heavy boots in the next corridor. Watch your corners, Sergeant!',
];

const OUTRO_TEMPLATES = [
  'Sector locked down. Solid work, Delta One. Next operation uploaded.',
  'Area clear. Command confirms all transmitters secured. Ready to move out.',
  'Hostiles neutralized. Cloud ceiling holding steady—preparing extraction route.',
  'Mission accomplished. Shadow Protocol advancing to the next objective.',
];

export const CAMPAIGN_MISSIONS: CampaignMissionDef[] = MISSION_SPECS.map((spec, idx) => {
  const num = String(idx + 1).padStart(2, '0');
  const mapLabel =
    spec.mapId === 'trench' ? 'the Trench' : spec.mapId === 'town' ? 'Abandoned Town' : 'the Bunker';
  const tier = Math.floor(idx / 10); // 0..3
  const isOpFinale = (idx + 1) % 10 === 0;
  return {
    id: idx + 1,
    operation: spec.op,
    mapId: spec.mapId,
    title: `${num}. ${spec.name}`,
    objectiveLabel: spec.obj,
    waves: Math.min(4, 2 + Math.floor(idx / 12) + (isOpFinale ? 1 : 0)),
    enemiesPerWave: Math.min(10, 4 + tier + (idx % 3 === 0 ? 1 : 0)),
    hasHeavy: isOpFinale || (idx >= 15 && idx % 5 === 0),
    introDialogue: [
      {
        id: `m${idx + 1}-i1`,
        speaker: 'sable',
        speakerName: 'SABLE',
        role: 'Command Radio',
        text: INTRO_TEMPLATES[idx % INTRO_TEMPLATES.length](spec.name, mapLabel),
        durationMs: 3200,
      },
      {
        id: `m${idx + 1}-i2`,
        speaker: 'vance',
        speakerName: 'SGT. VANCE',
        role: 'Delta One',
        text: `Copy Sable. Weapons suppressed, optics zeroed. Moving out.`,
        durationMs: 2800,
      },
    ],
    midDialogue: [
      {
        id: `m${idx + 1}-m1`,
        speaker: idx % 2 === 0 ? 'kowalski' : 'enemy',
        speakerName: idx % 2 === 0 ? 'CPL. KOWALSKI' : 'UNKNOWN',
        role: idx % 2 === 0 ? 'Recon' : 'Intercepted Channel',
        text: MID_TEMPLATES[idx % MID_TEMPLATES.length],
        durationMs: 2900,
      },
    ],
    outroDialogue: [
      {
        id: `m${idx + 1}-o1`,
        speaker: 'sable',
        speakerName: 'SABLE',
        role: 'Command Radio',
        text: OUTRO_TEMPLATES[idx % OUTRO_TEMPLATES.length],
        durationMs: 3100,
      },
    ],
  };
});

const CLEARED_MISSIONS_KEY = 'delta_force_cleared_missions_v1';

export function loadClearedMissions(): number[] {
  try {
    const raw = localStorage.getItem(CLEARED_MISSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n) => typeof n === 'number') : [];
  } catch {
    return [];
  }
}

export function saveClearedMissions(ids: number[]): void {
  try {
    localStorage.setItem(CLEARED_MISSIONS_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore storage errors
  }
}

export function createEmptyCustomMap(name = 'New Sector', theme: MapTheme = 'town'): CustomMapData {
  const size = 24;
  const grid: TileKind[] = new Array(size * size).fill('empty');
  for (let i = 0; i < size; i++) {
    grid[i] = theme === 'town' ? 'building' : 'wall';
    grid[(size - 1) * size + i] = theme === 'town' ? 'building' : 'wall';
    grid[i * size] = theme === 'town' ? 'building' : 'wall';
    grid[i * size + (size - 1)] = theme === 'town' ? 'building' : 'wall';
  }
  grid[2 * size + 2] = 'spawn';
  grid[2 * size + (size - 3)] = 'spawn';
  grid[(size - 3) * size + 2] = 'spawn';
  grid[(size - 3) * size + (size - 3)] = 'spawn';
  grid[12 * size + 12] = 'objective';
  grid[8 * size + 12] = 'enemy';
  grid[16 * size + 12] = 'enemy';
  grid[12 * size + 8] = 'light';
  grid[12 * size + 16] = 'light';

  return {
    id: `custom-${Date.now().toString(36)}`,
    name,
    author: 'Player',
    theme,
    brief: 'Custom tactical deployment sector.',
    size,
    cellSize: 3.2,
    fogDensity: THEME_ATMOSPHERE[theme].fogDensity,
    grid,
    builtIn: false,
    updatedAt: Date.now(),
  };
}

const CUSTOM_MAPS_KEY = 'ashen_sector_custom_maps_v1';

export function loadLocalCustomMaps(): CustomMapData[] {
  try {
    const raw = localStorage.getItem(CUSTOM_MAPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(validateMapData);
  } catch {
    return [];
  }
}

export function saveLocalCustomMaps(maps: CustomMapData[]): void {
  try {
    localStorage.setItem(CUSTOM_MAPS_KEY, JSON.stringify(maps));
  } catch {
    // Ignore storage quota issues
  }
}

export function validateMapData(raw: unknown): raw is CustomMapData {
  if (!raw || typeof raw !== 'object') return false;
  const m = raw as Record<string, unknown>;
  if (typeof m.id !== 'string' || typeof m.name !== 'string') return false;
  if (m.theme !== 'trench' && m.theme !== 'town' && m.theme !== 'bunker') return false;
  if (typeof m.size !== 'number' || m.size < 8 || m.size > 40) return false;
  if (!Array.isArray(m.grid) || m.grid.length !== m.size * m.size) return false;
  return true;
}

export function cellToWorld(gx: number, gz: number, map: CustomMapData): { x: number; z: number } {
  const half = (map.size * map.cellSize) / 2;
  return {
    x: gx * map.cellSize - half + map.cellSize * 0.5,
    z: gz * map.cellSize - half + map.cellSize * 0.5,
  };
}

export function extractSpawns(map: CustomMapData): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  for (let z = 0; z < map.size; z++) {
    for (let x = 0; x < map.size; x++) {
      if (map.grid[z * map.size + x] === 'spawn') {
        out.push(cellToWorld(x, z, map));
      }
    }
  }
  if (out.length === 0) out.push({ x: 0, z: 0 });
  return out;
}

export function extractEnemySpawns(map: CustomMapData): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  for (let z = 0; z < map.size; z++) {
    for (let x = 0; x < map.size; x++) {
      if (map.grid[z * map.size + x] === 'enemy') {
        out.push(cellToWorld(x, z, map));
      }
    }
  }
  if (out.length === 0) return extractSpawns(map);
  return out;
}

export function extractObjectives(map: CustomMapData): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  for (let z = 0; z < map.size; z++) {
    for (let x = 0; x < map.size; x++) {
      if (map.grid[z * map.size + x] === 'objective') {
        out.push(cellToWorld(x, z, map));
      }
    }
  }
  return out;
}
