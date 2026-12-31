export type GameMode = 'menu' | 'campaign' | 'multiplayer' | 'splitscreen';
export type SplitOrientation = 'horizontal' | 'vertical';
export type SplitSubMode = 'versus' | 'coop';
export type RenderPreset = 'ps1' | 'ps15' | 'ps2' | 'native';
export type MapTheme = 'trench' | 'town' | 'bunker';
export type WeaponId = 'm4' | 'shotgun' | 'mp5' | 'pistol';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  damage: number;
  fireRate: number; // shots per second
  magSize: number;
  reserveStart: number;
  reloadTime: number; // seconds
  spread: number; // radians hipfire
  adsSpread: number;
  pellets: number;
  recoilPitch: number;
  recoilKickZ: number;
  range: number;
  automatic: boolean;
  adsFov: number;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  m4: {
    id: 'm4',
    name: 'M4A1-SD Scoped',
    shortName: 'M4-SD',
    damage: 29,
    fireRate: 9.0,
    magSize: 30,
    reserveStart: 120,
    reloadTime: 1.85,
    spread: 0.02,
    adsSpread: 0.0015,
    pellets: 1,
    recoilPitch: 0.013,
    recoilKickZ: 0.075,
    range: 115,
    automatic: true,
    adsFov: 52,
  },
  shotgun: {
    id: 'shotgun',
    name: 'M870 Trench',
    shortName: 'M870',
    damage: 19,
    fireRate: 1.25,
    magSize: 6,
    reserveStart: 30,
    reloadTime: 2.1,
    spread: 0.085,
    adsSpread: 0.052,
    pellets: 7,
    recoilPitch: 0.068,
    recoilKickZ: 0.16,
    range: 28,
    automatic: false,
    adsFov: 60,
  },
  mp5: {
    id: 'mp5',
    name: 'MP5K Submachine',
    shortName: 'MP5K',
    damage: 21,
    fireRate: 12.2,
    magSize: 32,
    reserveStart: 160,
    reloadTime: 1.55,
    spread: 0.032,
    adsSpread: 0.011,
    pellets: 1,
    recoilPitch: 0.013,
    recoilKickZ: 0.065,
    range: 62,
    automatic: true,
    adsFov: 56,
  },
  pistol: {
    id: 'pistol',
    name: 'M1911-SD Pistol',
    shortName: 'M1911-SD',
    damage: 34,
    fireRate: 5.2,
    magSize: 8,
    reserveStart: 48,
    reloadTime: 1.15,
    spread: 0.018,
    adsSpread: 0.003,
    pellets: 1,
    recoilPitch: 0.018,
    recoilKickZ: 0.055,
    range: 72,
    automatic: false,
    adsFov: 56,
  },
};

export const WEAPON_ORDER: WeaponId[] = ['m4', 'shotgun', 'mp5', 'pistol'];

export type TileKind =
  | 'empty'
  | 'wall'      // Tall concrete/brick/earth wall
  | 'cover'     // Half-height sandbag / concrete barricade
  | 'building'  // Multi-story derelict structure
  | 'crate'     // Supply crate cover
  | 'pillar'    // Structural column / tree trunk
  | 'wire'      // Barbed wire / iron fence (slows/low obstacle)
  | 'light'     // Flickering overhead/pole tungsten or emergency lamp
  | 'spawn'     // Player spawn point
  | 'enemy'     // Campaign/coop enemy spawn marker
  | 'objective'; // Campaign relay / radio / lock objective

export interface MapAtmosphere {
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  ambientSky: string;
  ambientGround: string;
  keyColor: string;
  keyIntensity: number;
  lampColor: string;
  accentColor: string;
  indoor: boolean;
  ceilingHeight: number;
  weather: 'ash' | 'drizzle' | 'spores';
}

export interface CustomMapData {
  id: string;
  name: string;
  author: string;
  theme: MapTheme;
  brief: string;
  size: number; // grid width/height (e.g. 24)
  cellSize: number; // world units per cell (e.g. 3.0)
  fogDensity: number; // 0.015 - 0.065
  grid: TileKind[]; // flat row-major length size * size
  builtIn?: boolean;
  updatedAt?: number;
}

export type SpeakerId = 'vance' | 'kowalski' | 'sable' | 'murdoc' | 'enemy';

export type MissionObjectiveType =
  | 'clear_base'
  | 'hack'
  | 'demolition'
  | 'intel'
  | 'sabotage'
  | 'secure';

export interface DialogueLine {
  id: string;
  speaker: SpeakerId;
  speakerName: string;
  role: string;
  text: string;
  durationMs: number;
}

export interface PlayerHudState {
  hp: number;
  maxHp: number;
  ammo: number;
  reserve: number;
  weapon: WeaponId;
  reloading: boolean;
  reloadProgress: number;
  ads: boolean;
  sprinting: boolean;
  crouching: boolean;
  kills: number;
  deaths: number;
  hitMarker: number; // 0..1 fade
  hitHeadshot: boolean;
  damageFlash: number; // 0..1 fade
  damageAngle: number; // radians relative to look
  alive: boolean;
  respawnIn: number;
  score: number;
  nearObjective: boolean;
  objectiveProgress: number; // 0..1
  objectiveActionLabel?: string;
  x: number;
  z: number;
  yaw: number;
}

export interface RadarBlip {
  x: number;
  z: number;
  kind: 'enemy' | 'player' | 'objective';
}

export interface KillFeedEntry {
  id: string;
  killer: string;
  victim: string;
  weapon: string;
  time: number;
}

export interface CampaignState {
  missionIndex: number; // 0, 1, 2 or -1 custom
  missionTitle: string;
  objectiveLabel: string;
  objectiveType?: MissionObjectiveType;
  objectiveActionLabel?: string;
  objectivesDone: number;
  objectivesTotal: number;
  enemiesRemaining: number;
  wave: number;
  totalWaves: number;
  complete: boolean;
  failed: boolean;
}

export type TeamId = 'alpha' | 'bravo';

export interface RemotePlayerState {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  alive: boolean;
  weapon: WeaponId;
  kills: number;
  deaths: number;
  team: TeamId;
  isBot?: boolean;
  color: string;
  skinId?: string;
  gunSkinId?: string;
}

export interface LeaderboardEntry {
  name: string;
  kills: number;
  deaths: number;
  kd: number;
  wins: number;
  xp: number;
  level: number;
  missionsCleared: number;
  secretsFound: number;
  updatedAt: number;
}

export interface SecretPromptState {
  id: string;
  label: string;
  requiresCode: boolean;
  unlocked: boolean;
}

export interface RoomSummary {
  id: string;
  name: string;
  mapId: string;
  mapName: string;
  players: number;
  maxPlayers: number;
  hasCustomMap: boolean;
  teamCounts: { alpha: number; bravo: number };
}

export interface GameSnapshot {
  mode: GameMode;
  pointerLocked: boolean;
  paused: boolean;
  mapId: string;
  mapName: string;
  p1: PlayerHudState;
  p2?: PlayerHudState;
  blips: RadarBlip[];
  killFeed: KillFeedEntry[];
  campaign?: CampaignState;
  activeDialogue?: DialogueLine | null;
  mpPlayers: RemotePlayerState[];
  mpSelfId?: string | null;
  mpTeamScores?: { alpha: number; bravo: number };
  mpWinner?: string | null;
  mpTimeLeft?: number;
  mpKillLimit?: number;
  splitSubMode?: SplitSubMode;
  splitWinner?: string | null;
  secretPrompt?: SecretPromptState | null;
  foundSecrets?: string[];
  inPaddedRoom?: boolean;
}

export interface RenderResolution {
  id: RenderPreset;
  label: string;
  width: number; // 0 = native
  height: number;
  jitter: number; // vertex snap strength 0..1
}

export const RENDER_PRESETS: RenderResolution[] = [
  { id: 'ps1', label: 'PS1 (320×240)', width: 320, height: 240, jitter: 1.0 },
  { id: 'ps15', label: 'PS1+ (480×360)', width: 480, height: 360, jitter: 0.55 },
  { id: 'ps2', label: 'PS2 (640×480)', width: 640, height: 480, jitter: 0.2 },
  { id: 'native', label: 'Native', width: 0, height: 0, jitter: 0 },
];
