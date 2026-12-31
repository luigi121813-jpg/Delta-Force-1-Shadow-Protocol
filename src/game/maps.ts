import {
  CustomMapData,
  DialogueLine,
  MapAtmosphere,
  MapTheme,
  MissionObjectiveType,
  TileKind,
} from './types';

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

export const OBJECTIVE_TYPE_LABELS: Record<MissionObjectiveType, string> = {
  clear_base: 'BLOW UP & CLEAR',
  hack: 'CYBER HACK',
  demolition: 'DEMOLITION',
  intel: 'RECOVER INTEL',
  sabotage: 'SABOTAGE',
  secure: 'SECURE RELAY',
};

export const OBJECTIVE_ACTION_LABELS: Record<MissionObjectiveType, string> = {
  clear_base: 'Planting C4 on Base',
  hack: 'Murdoc Hacking Node',
  demolition: 'Setting Demo Charge',
  intel: 'Downloading Intel',
  sabotage: 'Sabotaging Relay',
  secure: 'Securing Beacon',
};

export interface CampaignMissionDef {
  id: number;
  operation: string;
  mapId: string;
  title: string;
  objectiveLabel: string;
  objectiveType: MissionObjectiveType;
  actionLabel: string;
  waves: number;
  enemiesPerWave: number;
  hasHeavy: boolean;
  introDialogue: DialogueLine[];
  midDialogue: DialogueLine[];
  outroDialogue: DialogueLine[];
}

const MISSION_SPECS: Array<{
  op: string;
  mapId: string;
  name: string;
  type: MissionObjectiveType;
  obj: string;
}> = [
  // Operation I: Iron Horizon (Missions 1–10)
  { op: 'Op I: Iron Horizon', mapId: 'trench', name: 'Breach & Destroy', type: 'clear_base', obj: 'Plant C4 to blow up the enemy base & clear all hostiles' },
  { op: 'Op I: Iron Horizon', mapId: 'trench', name: 'Firewall Zero', type: 'hack', obj: 'Hold the relay while Murdoc hacks enemy cyber locks' },
  { op: 'Op I: Iron Horizon', mapId: 'town', name: 'Dead Depot', type: 'demolition', obj: 'Blow up 3 enemy ammo depots in the town square' },
  { op: 'Op I: Iron Horizon', mapId: 'trench', name: 'Gray Ridge', type: 'secure', obj: 'Secure ridge radio relays & hold against counterattack' },
  { op: 'Op I: Iron Horizon', mapId: 'town', name: 'Silent Avenue', type: 'intel', obj: 'Recover encrypted courier intel along the main road' },
  { op: 'Op I: Iron Horizon', mapId: 'bunker', name: 'Sub-Level Four', type: 'hack', obj: 'Cover Murdoc while breaching both inner bunker locks' },
  { op: 'Op I: Iron Horizon', mapId: 'trench', name: 'Ashen Crossing', type: 'sabotage', obj: 'Sabotage mortar targeting relays across no-man’s-land' },
  { op: 'Op I: Iron Horizon', mapId: 'town', name: 'Empty Parish', type: 'clear_base', obj: 'Blow up the church ruin outpost & clear the garrison' },
  { op: 'Op I: Iron Horizon', mapId: 'bunker', name: 'Rust Corridor', type: 'sabotage', obj: 'Overload generator hall turbines & cut lock power' },
  { op: 'Op I: Iron Horizon', mapId: 'bunker', name: 'Signal Zero', type: 'demolition', obj: 'Detonate the sector jammer & eliminate the commander' },

  // Operation II: Pale Fog (Missions 11–20)
  { op: 'Op II: Pale Fog', mapId: 'town', name: 'Cold Asphalt', type: 'intel', obj: 'Extract black-box telemetry from courier transmitters' },
  { op: 'Op II: Pale Fog', mapId: 'trench', name: 'Shell Crater', type: 'clear_base', obj: 'Destroy the eastern trench bunker & sweep survivors' },
  { op: 'Op II: Pale Fog', mapId: 'town', name: 'Boarded Row', type: 'sabotage', obj: 'Disable enemy ambush relays between apartments' },
  { op: 'Op II: Pale Fog', mapId: 'bunker', name: 'Vault Seven', type: 'hack', obj: 'Decrypt auxiliary power firewalls with Murdoc' },
  { op: 'Op II: Pale Fog', mapId: 'trench', name: 'Timber Line', type: 'secure', obj: 'Capture forward listening posts along the ridge' },
  { op: 'Op II: Pale Fog', mapId: 'town', name: 'Fog Line', type: 'demolition', obj: 'Plant C4 on fuel caches holding the intersection' },
  { op: 'Op II: Pale Fog', mapId: 'bunker', name: 'Concrete Drift', type: 'clear_base', obj: 'Blow up loading bay stores & clear all guards' },
  { op: 'Op II: Pale Fog', mapId: 'trench', name: 'Zero Visibility', type: 'intel', obj: 'Seize field cipher logs from flank trench posts' },
  { op: 'Op II: Pale Fog', mapId: 'town', name: 'Rusted Sedan', type: 'hack', obj: 'Override enemy drone uplink terminals in the fog' },
  { op: 'Op II: Pale Fog', mapId: 'bunker', name: 'Deep Lock', type: 'sabotage', obj: 'Destroy command relay cores & break the captain’s ring' },

  // Operation III: Hollow Echo (Missions 21–30)
  { op: 'Op III: Hollow Echo', mapId: 'trench', name: 'Northern Ditch', type: 'demolition', obj: 'Blow up enemy artillery batteries in the north ditch' },
  { op: 'Op III: Hollow Echo', mapId: 'bunker', name: 'Siren Hall', type: 'hack', obj: 'Restore encrypted radio uplink inside Sub-Level Two' },
  { op: 'Op III: Hollow Echo', mapId: 'town', name: 'Market Ghost', type: 'secure', obj: 'Secure all courtyard signal boxes from hostiles' },
  { op: 'Op III: Hollow Echo', mapId: 'trench', name: 'Barbed Perimeter', type: 'clear_base', obj: 'Breach fortified wire outpost, blow it, & clear squads' },
  { op: 'Op III: Hollow Echo', mapId: 'bunker', name: 'Fuel Depot', type: 'demolition', obj: 'Rig bunker fuel drums with C4 & eliminate heavies' },
  { op: 'Op III: Hollow Echo', mapId: 'town', name: 'Ash Street', type: 'intel', obj: 'Recover orders from retreating radio officers' },
  { op: 'Op III: Hollow Echo', mapId: 'trench', name: 'Overcast Push', type: 'sabotage', obj: 'Cripple central dugout radar relays under fire' },
  { op: 'Op III: Hollow Echo', mapId: 'bunker', name: 'Flooded Pipe', type: 'hack', obj: 'Bypass submerged security servers with Murdoc' },
  { op: 'Op III: Hollow Echo', mapId: 'town', name: 'Clocktower Fog', type: 'secure', obj: 'Hold three village transmitters until uplink locks' },
  { op: 'Op III: Hollow Echo', mapId: 'trench', name: 'Last Parapet', type: 'clear_base', obj: 'Level the Trench Warden command base & clear all troops' },

  // Operation IV: Shadow Protocol (Missions 31–40)
  { op: 'Op IV: Shadow Protocol', mapId: 'bunker', name: 'Silent Entry', type: 'hack', obj: 'Crack inner biometric checkpoints with Murdoc' },
  { op: 'Op IV: Shadow Protocol', mapId: 'town', name: 'Severed Wire', type: 'sabotage', obj: 'Cut enemy fiber & supply relays across the square' },
  { op: 'Op IV: Shadow Protocol', mapId: 'trench', name: 'Red Horizon', type: 'clear_base', obj: 'Demolish the reinforced eastern base & clear hostiles' },
  { op: 'Op IV: Shadow Protocol', mapId: 'bunker', name: 'Core Access', type: 'sabotage', obj: 'Overload final blast door cooling generators' },
  { op: 'Op IV: Shadow Protocol', mapId: 'town', name: 'Ghost Garrison', type: 'demolition', obj: 'Blow up elite weapon lockers hidden across town' },
  { op: 'Op IV: Shadow Protocol', mapId: 'trench', name: 'Deadfall', type: 'secure', obj: 'Hold relay positions through heavy gunship waves' },
  { op: 'Op IV: Shadow Protocol', mapId: 'bunker', name: 'Iron Chamber', type: 'clear_base', obj: 'Wipe out the rapid-response base & blow the core' },
  { op: 'Op IV: Shadow Protocol', mapId: 'town', name: 'Clouded Sky', type: 'intel', obj: 'Download black-box flight & missile guidance logs' },
  { op: 'Op IV: Shadow Protocol', mapId: 'trench', name: 'Breach Protocol', type: 'demolition', obj: 'Level outer defense brigade depots before assault' },
  { op: 'Op IV: Shadow Protocol', mapId: 'bunker', name: 'Shadow Protocol', type: 'clear_base', obj: 'Blow up the directive mainframe & kill the Commander' },
];

const MURDOC_INTRO_BY_TYPE: Record<MissionObjectiveType, string> = {
  clear_base: 'Charges are hot, Vance. Get me and Kowalski to their outpost—we blow the base and clear every last hostile.',
  hack: 'Leave the firewall to me. Just keep their rifles off my back while I crack their network node.',
  demolition: 'Thermal telemetry marked their ammo dumps. Plant C4 on each crate stack and stand back!',
  intel: 'Their encrypted drives are broadcasting on 2.4 gigs. Reach the hardcase and I will pull the keys.',
  sabotage: 'I spotted a flaw in their relay grid. Fry those power junctions and their whole defense goes dark.',
  secure: 'Keep the zone clean while I lock our encrypted uplink onto the sector beacon.',
};

const MURDOC_MID_BY_TYPE: Record<MissionObjectiveType, string> = {
  clear_base: 'Boom! Structure integrity dropping fast—watch the smoke, reinforcements inbound!',
  hack: 'I am inside their subnet! Decrypting cipher keys now—hold the perimeter!',
  demolition: 'Detonation confirmed! That shook the whole grid. Move to the next cache!',
  intel: 'Packet transfer locked. I have half the dossier—grab the remaining drive!',
  sabotage: 'Relay shorted out! Their radar just dropped off my scanner!',
  secure: 'Uplink synced. Kowalski, keep covering our flank!',
};

const INTRO_TEMPLATES: Record<MissionObjectiveType, (n: string, map: string) => string> = {
  clear_base: (n, map) => `Delta One, ${n} is go in ${map}. Blow up the enemy base and clear every hostile.`,
  hack: (n, map) => `Murdoc is linked in for ${n} at ${map}. Escort him to the terminal and hold the line.`,
  demolition: (n, map) => `Operation ${n} live in ${map}. Rig enemy depots with C4 and neutralize resistance.`,
  intel: (n, map) => `Intercept confirms sensitive intel inside ${map}. Execute ${n} before they wipe it.`,
  sabotage: (n, map) => `Cut their grid at ${map}. Begin ${n} and cripple every relay node.`,
  secure: (n, map) => `Hold ${map} and execute ${n}. Keep your squad together under heavy fire.`,
};

const OUTRO_TEMPLATES: Record<MissionObjectiveType, string> = {
  clear_base: 'Enemy base leveled and sector cleared. Solid teamwork, Vance, Murdoc, and Kowalski.',
  hack: 'Full network access secured. Murdoc extracted every key without leaving a trace.',
  demolition: 'All enemy depots reduced to ash. Extraction corridor is wide open.',
  intel: 'Encrypted intel verified back at HQ. Uploading next target coordinates.',
  sabotage: 'Power and relay grid offline. Enemy coordination is blind in this sector.',
  secure: 'Sector beacons locked down. Delta One moving out to next operation.',
};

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
    objectiveType: spec.type,
    actionLabel: OBJECTIVE_ACTION_LABELS[spec.type],
    waves: Math.min(4, 2 + Math.floor(idx / 12) + (isOpFinale ? 1 : 0)),
    enemiesPerWave: Math.min(10, 4 + tier + (idx % 3 === 0 ? 1 : 0)),
    hasHeavy: isOpFinale || (idx >= 15 && idx % 5 === 0),
    introDialogue: [
      {
        id: `m${idx + 1}-i1`,
        speaker: 'sable',
        speakerName: 'SABLE',
        role: 'Command Radio',
        text: INTRO_TEMPLATES[spec.type](spec.name, mapLabel),
        durationMs: 3600,
      },
      {
        id: `m${idx + 1}-i2`,
        speaker: 'murdoc',
        speakerName: 'MURDOC',
        role: 'Cyber & Tech Ops',
        text: MURDOC_INTRO_BY_TYPE[spec.type],
        durationMs: 3900,
      },
      {
        id: `m${idx + 1}-i3`,
        speaker: idx % 2 === 0 ? 'kowalski' : 'vance',
        speakerName: idx % 2 === 0 ? 'CPL. KOWALSKI' : 'SGT. VANCE',
        role: idx % 2 === 0 ? 'Heavy Point' : 'Delta One',
        text:
          idx % 2 === 0
            ? 'On your six, Sergeant. Weapons free—nobody touches Murdoc.'
            : 'Copy that. Weapons suppressed, squad stay tight. Moving out.',
        durationMs: 2900,
      },
    ],
    midDialogue: [
      {
        id: `m${idx + 1}-m1`,
        speaker: idx % 3 === 1 ? 'enemy' : 'murdoc',
        speakerName: idx % 3 === 1 ? 'UNKNOWN' : 'MURDOC',
        role: idx % 3 === 1 ? 'Intercepted Channel' : 'Cyber & Tech Ops',
        text:
          idx % 3 === 1
            ? 'Alert! Delta infiltrators hit the sector grid—send air support now!'
            : MURDOC_MID_BY_TYPE[spec.type],
        durationMs: 3400,
      },
    ],
    outroDialogue: [
      {
        id: `m${idx + 1}-o1`,
        speaker: 'sable',
        speakerName: 'SABLE',
        role: 'Command Radio',
        text: OUTRO_TEMPLATES[spec.type],
        durationMs: 3400,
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
