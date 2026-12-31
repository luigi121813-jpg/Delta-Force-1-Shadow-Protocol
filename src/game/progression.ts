export interface PlayerSkinDef {
  id: string;
  name: string;
  uniformHex: number;
  gearHex: number;
  accentHex: string;
  killsRequired: number;
  coinCost: number;
  headgear: 'helmet' | 'cap' | 'beanie' | 'beret';
  desc: string;
}

export interface GunSkinDef {
  id: string;
  name: string;
  bodyHex: number;
  trimHex: number;
  stockHex: number;
  accentHex: string;
  killsRequired: number;
  coinCost: number;
  desc: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  xpReward: number;
  coinReward: number;
  check: (s: SaveData) => boolean;
}

export interface SaveData {
  version: number;
  callsign: string;
  dCoins: number;
  xp: number;
  totalKills: number;
  totalDeaths: number;
  mpKills: number;
  mpDeaths: number;
  mpWins: number;
  matchesPlayed: number;
  headshots: number;
  clearedMissions: number[];
  secretsFound: string[];
  unlockedSkins: string[];
  unlockedGunSkins: string[];
  equippedSkin: string;
  equippedGunSkin: string;
  achievements: string[];
  savedCampaign?: { missionIndex: number; wave: number; savedAt: number } | null;
  updatedAt: number;
}

export const PLAYER_SKINS: PlayerSkinDef[] = [
  {
    id: 'delta_olive',
    name: 'Delta Olive',
    uniformHex: 0x52614a,
    gearHex: 0x2f332c,
    accentHex: '#8fa37c',
    killsRequired: 0,
    coinCost: 0,
    headgear: 'helmet',
    desc: 'Standard overcast field BDU.',
  },
  {
    id: 'fog_recon',
    name: 'Fog Recon',
    uniformHex: 0x5c676e,
    gearHex: 0x31383c,
    accentHex: '#94aab5',
    killsRequired: 5,
    coinCost: 25,
    headgear: 'beanie',
    desc: 'Slate urban cloak & knit watch cap.',
  },
  {
    id: 'desert_fox',
    name: 'Desert Fox',
    uniformHex: 0x8f7e63,
    gearHex: 0x453b2d,
    accentHex: '#c9b183',
    killsRequired: 15,
    coinCost: 50,
    headgear: 'cap',
    desc: 'Arid tan patrol jacket & canvas rig.',
  },
  {
    id: 'urban_ghost',
    name: 'Urban Ghost',
    uniformHex: 0x767c80,
    gearHex: 0x2e3236,
    accentHex: '#c4cdd2',
    killsRequired: 30,
    coinCost: 75,
    headgear: 'helmet',
    desc: 'Low-contrast ash-grey camo suit.',
  },
  {
    id: 'red_beret',
    name: 'Strike Beret',
    uniformHex: 0x3f4742,
    gearHex: 0x262624,
    accentHex: '#b84339',
    killsRequired: 50,
    coinCost: 100,
    headgear: 'beret',
    desc: 'Veteran assault officer kit.',
  },
  {
    id: 'shadow_cmd',
    name: 'Shadow Protocol',
    uniformHex: 0x2c3033,
    gearHex: 0x1a1c1f,
    accentHex: '#d4b46a',
    killsRequired: 85,
    coinCost: 150,
    headgear: 'helmet',
    desc: 'Black-ops charcoal tactical rig.',
  },
];

export const GUN_SKINS: GunSkinDef[] = [
  {
    id: 'standard',
    name: 'Standard Issue',
    bodyHex: 0x262a2c,
    trimHex: 0x3b4042,
    stockHex: 0x3c4338,
    accentHex: '#7d8782',
    killsRequired: 0,
    coinCost: 0,
    desc: 'Factory parkerized steel finish.',
  },
  {
    id: 'od_camo',
    name: 'Woodland OD',
    bodyHex: 0x3f4d36,
    trimHex: 0x2d3627,
    stockHex: 0x4f4332,
    accentHex: '#8ba375',
    killsRequired: 5,
    coinCost: 25,
    desc: 'Matte olive-drab field spray.',
  },
  {
    id: 'arctic_fog',
    name: 'Overcast Frost',
    bodyHex: 0x7e888f,
    trimHex: 0x454d52,
    stockHex: 0x9aa4ab,
    accentHex: '#d4dee3',
    killsRequired: 15,
    coinCost: 50,
    desc: 'Pale mist digital steel coat.',
  },
  {
    id: 'bronze_trench',
    name: 'Trench Bronze',
    bodyHex: 0x6e5438,
    trimHex: 0x3b2e21,
    stockHex: 0x4a3826,
    accentHex: '#c99b63',
    killsRequired: 30,
    coinCost: 75,
    desc: 'Weathered brass-oxide patina.',
  },
  {
    id: 'crimson_ops',
    name: 'Crimson Vector',
    bodyHex: 0x6b2824,
    trimHex: 0x292525,
    stockHex: 0x38201e,
    accentHex: '#d45a4e',
    killsRequired: 55,
    coinCost: 100,
    desc: 'Dark anodized blood-red alloy.',
  },
  {
    id: 'gold_protocol',
    name: 'Gold Protocol',
    bodyHex: 0xb89640,
    trimHex: 0x3a3222,
    stockHex: 0x2b2720,
    accentHex: '#f0cf70',
    killsRequired: 85,
    coinCost: 150,
    desc: 'Brushed gold command finish.',
  },
];

export const SECRET_ROOMS = [
  {
    id: 'padded_2877',
    mapId: 'bunker',
    title: 'Cell 2877 (White Padded Room)',
    code: '2877',
    hint: 'Locked containment door on Bunker east wall.',
  },
  {
    id: 'trench_cache',
    mapId: 'trench',
    title: 'Forgotten Signal Dugout',
    code: '',
    hint: 'Hidden radio door along the Trench north wall.',
  },
  {
    id: 'town_cellar',
    mapId: 'town',
    title: 'Abandoned Watchman Room',
    code: '',
    hint: 'Sealed backroom door along Town west lane.',
  },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_blood',
    title: 'First Contact',
    desc: 'Score your first elimination.',
    xpReward: 50,
    coinReward: 10,
    check: (s) => s.totalKills >= 1,
  },
  {
    id: 'kills_10',
    title: 'Point Man',
    desc: 'Eliminate 10 hostiles or players.',
    xpReward: 100,
    coinReward: 15,
    check: (s) => s.totalKills >= 10,
  },
  {
    id: 'kills_50',
    title: 'Reaper Squad',
    desc: 'Eliminate 50 hostiles or players.',
    xpReward: 250,
    coinReward: 30,
    check: (s) => s.totalKills >= 50,
  },
  {
    id: 'kills_100',
    title: 'Centurion',
    desc: 'Reach 100 total eliminations.',
    xpReward: 500,
    coinReward: 50,
    check: (s) => s.totalKills >= 100,
  },
  {
    id: 'headhunter',
    title: 'Clean Optics',
    desc: 'Land 10 headshots.',
    xpReward: 120,
    coinReward: 15,
    check: (s) => s.headshots >= 10,
  },
  {
    id: 'mission_1',
    title: 'Into the Fog',
    desc: 'Complete your first campaign mission.',
    xpReward: 120,
    coinReward: 15,
    check: (s) => s.clearedMissions.length >= 1,
  },
  {
    id: 'mission_10',
    title: 'Iron Horizon',
    desc: 'Complete 10 campaign missions.',
    xpReward: 300,
    coinReward: 35,
    check: (s) => s.clearedMissions.length >= 10,
  },
  {
    id: 'mission_20',
    title: 'Pale Fog Veteran',
    desc: 'Complete 20 campaign missions.',
    xpReward: 500,
    coinReward: 50,
    check: (s) => s.clearedMissions.length >= 20,
  },
  {
    id: 'mission_40',
    title: 'Shadow Protocol Complete',
    desc: 'Clear all 40 campaign missions.',
    xpReward: 1000,
    coinReward: 125,
    check: (s) => s.clearedMissions.length >= 40,
  },
  {
    id: 'mp_win_1',
    title: 'Skirmish Victor',
    desc: 'Win a multiplayer match (+25 D-Coins).',
    xpReward: 150,
    coinReward: 15,
    check: (s) => s.mpWins >= 1,
  },
  {
    id: 'mp_win_5',
    title: 'Apex Operator',
    desc: 'Win 5 multiplayer matches.',
    xpReward: 350,
    coinReward: 40,
    check: (s) => s.mpWins >= 5,
  },
  {
    id: 'secret_first',
    title: 'Off the Record',
    desc: 'Discover any hidden secret room.',
    xpReward: 125,
    coinReward: 15,
    check: (s) => s.secretsFound.length >= 1,
  },
  {
    id: 'secret_2877',
    title: 'Cell 2877',
    desc: 'Unlock the white padded room (code 2877).',
    xpReward: 250,
    coinReward: 30,
    check: (s) => s.secretsFound.includes('padded_2877'),
  },
  {
    id: 'secret_all',
    title: 'Every Whisper',
    desc: 'Find all 3 hidden secret rooms.',
    xpReward: 400,
    coinReward: 50,
    check: (s) => s.secretsFound.length >= 3,
  },
];

const SAVE_KEY = 'delta_force_save_v1';

export function getLevelFromXp(xp: number): { level: number; rank: string; progress: number; nextXp: number } {
  const perLevel = 250;
  const level = Math.floor(xp / perLevel) + 1;
  const progress = (xp % perLevel) / perLevel;
  const ranks = [
    'Private',
    'PFC',
    'Corporal',
    'Sergeant',
    'Staff Sgt',
    'Master Sgt',
    'Lieutenant',
    'Captain',
    'Major',
    'Colonel',
    'Shadow Lead',
  ];
  const rank = ranks[Math.min(ranks.length - 1, Math.floor((level - 1) / 1))];
  return { level, rank, progress, nextXp: level * perLevel };
}

export function createDefaultSave(): SaveData {
  return {
    version: 1,
    callsign: 'VANCE_01',
    dCoins: 0,
    xp: 0,
    totalKills: 0,
    totalDeaths: 0,
    mpKills: 0,
    mpDeaths: 0,
    mpWins: 0,
    matchesPlayed: 0,
    headshots: 0,
    clearedMissions: [],
    secretsFound: [],
    unlockedSkins: ['delta_olive'],
    unlockedGunSkins: ['standard'],
    equippedSkin: 'delta_olive',
    equippedGunSkin: 'standard',
    achievements: [],
    updatedAt: Date.now(),
  };
}

export function loadSaveData(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) {
      // Migrate legacy cleared missions if present
      const legacy = localStorage.getItem('delta_force_cleared_missions_v1');
      const base = createDefaultSave();
      if (legacy) {
        const parsed = JSON.parse(legacy);
        if (Array.isArray(parsed)) {
          base.clearedMissions = parsed.filter((n) => typeof n === 'number');
        }
      }
      return base;
    }
    const parsed = JSON.parse(raw);
    return validateSaveData(parsed) ?? createDefaultSave();
  } catch {
    return createDefaultSave();
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    const stamped = { ...data, updatedAt: Date.now() };
    localStorage.setItem(SAVE_KEY, JSON.stringify(stamped));
    // Keep legacy key mirrored for compatibility
    localStorage.setItem('delta_force_cleared_missions_v1', JSON.stringify(stamped.clearedMissions));
  } catch {
    // ignore quota errors
  }
}

export function validateSaveData(raw: unknown): SaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const def = createDefaultSave();
  return {
    version: 1,
    callsign: typeof r.callsign === 'string' ? r.callsign.trim().slice(0, 16) || 'VANCE_01' : def.callsign,
    dCoins: typeof r.dCoins === 'number' && Number.isFinite(r.dCoins) ? Math.max(0, Math.floor(r.dCoins)) : 0,
    xp: typeof r.xp === 'number' && Number.isFinite(r.xp) ? Math.max(0, Math.floor(r.xp)) : 0,
    totalKills: typeof r.totalKills === 'number' && Number.isFinite(r.totalKills) ? Math.max(0, Math.floor(r.totalKills)) : 0,
    totalDeaths: typeof r.totalDeaths === 'number' && Number.isFinite(r.totalDeaths) ? Math.max(0, Math.floor(r.totalDeaths)) : 0,
    mpKills: typeof r.mpKills === 'number' && Number.isFinite(r.mpKills) ? Math.max(0, Math.floor(r.mpKills)) : 0,
    mpDeaths: typeof r.mpDeaths === 'number' && Number.isFinite(r.mpDeaths) ? Math.max(0, Math.floor(r.mpDeaths)) : 0,
    mpWins: typeof r.mpWins === 'number' && Number.isFinite(r.mpWins) ? Math.max(0, Math.floor(r.mpWins)) : 0,
    matchesPlayed: typeof r.matchesPlayed === 'number' && Number.isFinite(r.matchesPlayed) ? Math.max(0, Math.floor(r.matchesPlayed)) : 0,
    headshots: typeof r.headshots === 'number' && Number.isFinite(r.headshots) ? Math.max(0, Math.floor(r.headshots)) : 0,
    clearedMissions: Array.isArray(r.clearedMissions)
      ? Array.from(new Set(r.clearedMissions.filter((n): n is number => typeof n === 'number')))
      : [],
    secretsFound: Array.isArray(r.secretsFound)
      ? Array.from(new Set(r.secretsFound.filter((s): s is string => typeof s === 'string')))
      : [],
    unlockedSkins: Array.isArray(r.unlockedSkins)
      ? Array.from(new Set(['delta_olive', ...r.unlockedSkins.filter((s): s is string => typeof s === 'string')]))
      : ['delta_olive'],
    unlockedGunSkins: Array.isArray(r.unlockedGunSkins)
      ? Array.from(new Set(['standard', ...r.unlockedGunSkins.filter((s): s is string => typeof s === 'string')]))
      : ['standard'],
    equippedSkin: typeof r.equippedSkin === 'string' ? r.equippedSkin : 'delta_olive',
    equippedGunSkin: typeof r.equippedGunSkin === 'string' ? r.equippedGunSkin : 'standard',
    achievements: Array.isArray(r.achievements)
      ? Array.from(new Set(r.achievements.filter((s): s is string => typeof s === 'string')))
      : [],
    savedCampaign:
      r.savedCampaign &&
      typeof r.savedCampaign === 'object' &&
      typeof (r.savedCampaign as { missionIndex?: unknown }).missionIndex === 'number'
        ? {
            missionIndex: Math.max(
              0,
              Math.floor((r.savedCampaign as { missionIndex: number }).missionIndex),
            ),
            wave: Math.max(
              1,
              Math.floor(Number((r.savedCampaign as { wave?: unknown }).wave) || 1),
            ),
            savedAt: Number((r.savedCampaign as { savedAt?: unknown }).savedAt) || Date.now(),
          }
        : null,
    updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : Date.now(),
  };
}

/**
 * Evaluates kill-milestone skin unlocks & achievements, returning updated save
 * and list of newly earned notification labels.
 */
export function evaluateUnlocksAndAchievements(input: SaveData): {
  next: SaveData;
  notifications: string[];
} {
  const next: SaveData = {
    ...input,
    unlockedSkins: [...input.unlockedSkins],
    unlockedGunSkins: [...input.unlockedGunSkins],
    achievements: [...input.achievements],
  };
  const notifications: string[] = [];

  for (const skin of PLAYER_SKINS) {
    if (next.totalKills >= skin.killsRequired && !next.unlockedSkins.includes(skin.id)) {
      next.unlockedSkins.push(skin.id);
      notifications.push(`Skin Unlocked: ${skin.name}`);
    }
  }
  for (const gskin of GUN_SKINS) {
    if (next.totalKills >= gskin.killsRequired && !next.unlockedGunSkins.includes(gskin.id)) {
      next.unlockedGunSkins.push(gskin.id);
      notifications.push(`Gun Skin Unlocked: ${gskin.name}`);
    }
  }

  for (const ach of ACHIEVEMENTS) {
    if (!next.achievements.includes(ach.id) && ach.check(next)) {
      next.achievements.push(ach.id);
      next.xp += ach.xpReward;
      next.dCoins += ach.coinReward;
      notifications.push(`Achievement: ${ach.title} (+${ach.xpReward} XP, +${ach.coinReward} D)`);
    }
  }

  return { next, notifications };
}
