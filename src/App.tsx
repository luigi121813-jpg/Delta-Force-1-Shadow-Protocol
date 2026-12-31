import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Award, Coins, Save, Shield, Trophy, Volume2, VolumeX } from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { AchievementsModal } from './components/AchievementsModal';
import { ArmoryModal } from './components/ArmoryModal';
import { CampaignSelect } from './components/CampaignSelect';
import { CodecDialogue } from './components/CodecDialogue';
import { KeypadModal } from './components/KeypadModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { MapEditor } from './components/MapEditor';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { PlayerHud } from './components/PlayerHud';
import { SaveFileModal } from './components/SaveFileModal';
import { auth, loadCloudSave, signInWithGoogle, signOutAccount, writeCloudSave } from './firebase';
import { GameEngine } from './game/GameEngine';
import {
  BUILT_IN_MAPS,
  CAMPAIGN_MISSIONS,
  OBJECTIVE_TYPE_LABELS,
  loadLocalCustomMaps,
  saveClearedMissions,
  saveLocalCustomMaps,
} from './game/maps';
import {
  SaveData,
  evaluateUnlocksAndAchievements,
  getLevelFromXp,
  loadSaveData,
  persistSaveData,
} from './game/progression';
import { DifficultyLevel, LanguageCode, TRANSLATIONS } from './game/i18n';
import { ps1Audio } from './game/ps1Audio';
import {
  CustomMapData,
  GameSnapshot,
  RENDER_PRESETS,
  RemotePlayerState,
  RenderPreset,
  SplitOrientation,
  SplitSubMode,
} from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [customMaps, setCustomMaps] = useState<CustomMapData[]>(() => loadLocalCustomMaps());
  const allMaps = useMemo(() => [...BUILT_IN_MAPS, ...customMaps], [customMaps]);

  const [selectedMapId, setSelectedMapId] = useState<string>('trench');
  const [renderPreset, setRenderPreset] = useState<RenderPreset>('ps1');
  const [scanlines, setScanlines] = useState(true);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.7);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('operative');
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [introBanner, setIntroBanner] = useState<{
    key: number;
    operation: string;
    title: string;
    objective: string;
  } | null>(null);
  const [campaignSavedFlash, setCampaignSavedFlash] = useState(false);
  const [showBootLoader, setShowBootLoader] = useState(true);
  const [bootFading, setBootFading] = useState(false);
  const introTimerRef = useRef<number | null>(null);

  const [showEditor, setShowEditor] = useState(false);
  const [showMpLobby, setShowMpLobby] = useState(false);
  const [mpInitialSplit, setMpInitialSplit] = useState(false);
  const [showSplitSetup, setShowSplitSetup] = useState(false);
  const [showCampaignSelect, setShowCampaignSelect] = useState(false);
  const [showArmory, setShowArmory] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showAchievements, setShowAchievements] = useState(false);
  const [showSaveFile, setShowSaveFile] = useState(false);
  const [keypadPrompt, setKeypadPrompt] = useState<{ id: string; label: string } | null>(null);

  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;
  const [signedInUser, setSignedInUser] = useState<{ uid: string; email: string | null } | null>(null);
  const cloudSyncTimer = useRef<number | null>(null);
  const awardedWinnersRef = useRef<string | null>(null);
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);

  const clearedMissions = save.clearedMissions;
  const [splitOrient, setSplitOrient] = useState<SplitOrientation>('horizontal');
  const [splitMode, setSplitMode] = useState<SplitSubMode>('versus');
  const [showScoreboard, setShowScoreboard] = useState(false);

  const t = TRANSLATIONS[language];
  const levelInfo = getLevelFromXp(save.xp);

  const pushToast = useCallback((text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const scheduleCloudSync = useCallback((nextSave: SaveData) => {
    if (!auth.currentUser) return;
    if (cloudSyncTimer.current !== null) window.clearTimeout(cloudSyncTimer.current);
    cloudSyncTimer.current = window.setTimeout(() => {
      if (auth.currentUser) {
        void writeCloudSave(auth.currentUser.uid, nextSave).catch(() => {});
      }
    }, 1500);
  }, []);

  const applySaveUpdate = useCallback(
    (updater: (prev: SaveData) => SaveData) => {
      setSave((prev) => {
        const modified = updater(prev);
        const { next, notifications } = evaluateUnlocksAndAchievements(modified);
        persistSaveData(next);
        saveClearedMissions(next.clearedMissions);
        scheduleCloudSync(next);
        notifications.forEach((n) => pushToast(n));
        return next;
      });
    },
    [pushToast, scheduleCloudSync],
  );

  const [mouthOpen, setMouthOpen] = useState(0);
  const [snap, setSnap] = useState<GameSnapshot | null>(null);

  const selectedMap = useMemo(
    () => allMaps.find((m) => m.id === selectedMapId) ?? BUILT_IN_MAPS[0],
    [allMaps, selectedMapId],
  );

  // Sync server-saved custom maps on boot
  useEffect(() => {
    fetch('/api/maps')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || !Array.isArray(data.maps)) return;
        setCustomMaps((prev) => {
          const map = new Map<string, CustomMapData>();
          prev.forEach((m) => map.set(m.id, m));
          data.maps.forEach((m: CustomMapData) => {
            if (!map.has(m.id)) map.set(m.id, m);
          });
          return Array.from(map.values());
        });
      })
      .catch(() => {
        // Offline / local only fallback is already loaded from localStorage
      });
  }, []);

  // Subscribe to Firebase Auth and load cloud save when signed in
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (!user) {
        setSignedInUser(null);
        return;
      }
      setSignedInUser({ uid: user.uid, email: user.email });
      void loadCloudSave(user.uid)
        .then((remote) => {
          if (remote) {
            setSave((local) => {
              const merged: SaveData = {
                ...local,
                dCoins: Math.max(local.dCoins, remote.dCoins),
                xp: Math.max(local.xp, remote.xp),
                totalKills: Math.max(local.totalKills, remote.totalKills),
                totalDeaths: Math.max(local.totalDeaths, remote.totalDeaths),
                mpKills: Math.max(local.mpKills, remote.mpKills),
                mpDeaths: Math.max(local.mpDeaths, remote.mpDeaths),
                mpWins: Math.max(local.mpWins, remote.mpWins),
                matchesPlayed: Math.max(local.matchesPlayed, remote.matchesPlayed),
                headshots: Math.max(local.headshots, remote.headshots),
                clearedMissions: Array.from(new Set([...local.clearedMissions, ...remote.clearedMissions])),
                secretsFound: Array.from(new Set([...local.secretsFound, ...remote.secretsFound])),
                unlockedSkins: Array.from(new Set([...local.unlockedSkins, ...remote.unlockedSkins])),
                unlockedGunSkins: Array.from(new Set([...local.unlockedGunSkins, ...remote.unlockedGunSkins])),
                achievements: Array.from(new Set([...local.achievements, ...remote.achievements])),
              };
              persistSaveData(merged);
              return merged;
            });
          } else {
            void writeCloudSave(user.uid, saveRef.current).catch(() => {});
          }
        })
        .catch(() => {});
    });
    return unsub;
  }, []);

  // Keep engine synced with equipped skins & discovered secrets
  useEffect(() => {
    engineRef.current?.setEquippedSkins(save.equippedSkin, save.equippedGunSkin);
    engineRef.current?.setFoundSecrets(save.secretsFound);
  }, [save.equippedSkin, save.equippedGunSkin, save.secretsFound]);

  // Mount Three.js engine once
  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new GameEngine(mountRef.current, BUILT_IN_MAPS[0], {
      onSnapshot: (s) => {
        setSnap(s);
        if (s.campaign?.complete && s.campaign.missionIndex >= 0) {
          const id = s.campaign.missionIndex + 1;
          const mIdx = s.campaign.missionIndex;
          const needsClear = !saveRef.current.clearedMissions.includes(id);
          const hasMatchingSave = saveRef.current.savedCampaign?.missionIndex === mIdx;
          if (needsClear || hasMatchingSave) {
            applySaveUpdate((prev) => ({
              ...prev,
              xp: needsClear ? prev.xp + 150 : prev.xp,
              clearedMissions: needsClear
                ? Array.from(new Set([...prev.clearedMissions, id]))
                : prev.clearedMissions,
              savedCampaign:
                prev.savedCampaign?.missionIndex === mIdx ? null : prev.savedCampaign,
            }));
            if (needsClear) pushToast('Mission Cleared! +150 XP');
          }
        }
        // Award 25 D-Coins + 200 XP once per match win!
        const winKey = s.mpWinner ? `mp:${s.mpWinner}:${s.mapId}` : s.splitWinner ? `sp:${s.splitWinner}:${s.mapId}` : null;
        if (!winKey) {
          awardedWinnersRef.current = null;
        } else if (awardedWinnersRef.current !== winKey) {
          awardedWinnersRef.current = winKey;
          const myPlayer = s.mpPlayers.find((p) => p.id === s.mpSelfId);
          const won =
            (s.mpWinner &&
              myPlayer &&
              ((s.mpWinner === 'ALPHA TEAM' && myPlayer.team === 'alpha') ||
                (s.mpWinner === 'BRAVO TEAM' && myPlayer.team === 'bravo'))) ||
            (s.splitWinner && s.splitWinner === 'PLAYER 1');
          if (won) {
            applySaveUpdate((prev) => ({
              ...prev,
              dCoins: prev.dCoins + 25,
              xp: prev.xp + 200,
              mpWins: prev.mpWins + 1,
              matchesPlayed: prev.matchesPlayed + 1,
            }));
            pushToast('Victory! +25 D-Coins · +200 XP');
          } else {
            applySaveUpdate((prev) => ({
              ...prev,
              xp: prev.xp + 50,
              matchesPlayed: prev.matchesPlayed + 1,
            }));
            pushToast('Match Complete! +50 XP');
          }
        }
      },
      onDialogueMouth: (_speaking, open) => setMouthOpen(open),
      onKill: (headshot, isMp) => {
        applySaveUpdate((prev) => ({
          ...prev,
          totalKills: prev.totalKills + 1,
          mpKills: isMp ? prev.mpKills + 1 : prev.mpKills,
          headshots: headshot ? prev.headshots + 1 : prev.headshots,
          xp: prev.xp + 25 + (headshot ? 15 : 0),
        }));
      },
      onDeath: (isMp) => {
        applySaveUpdate((prev) => ({
          ...prev,
          totalDeaths: prev.totalDeaths + 1,
          mpDeaths: isMp ? prev.mpDeaths + 1 : prev.mpDeaths,
        }));
      },
      onSecretFound: (secretId) => {
        applySaveUpdate((prev) => ({
          ...prev,
          secretsFound: Array.from(new Set([...prev.secretsFound, secretId])),
          xp: prev.xp + 100,
        }));
        pushToast(secretId === 'padded_2877' ? 'Secret Unlocked: Cell 2877 (+100 XP)' : 'Secret Room Found! (+100 XP)');
      },
      onOpenKeypad: (id, label) => {
        setKeypadPrompt({ id, label });
      },
    });
    engine.setEquippedSkins(saveRef.current.equippedSkin, saveRef.current.equippedGunSkin);
    engine.setFoundSecrets(saveRef.current.secretsFound);
    engineRef.current = engine;

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.preventDefault();
        setShowScoreboard(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        setShowScoreboard(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      if (introTimerRef.current !== null) {
        window.clearTimeout(introTimerRef.current);
        introTimerRef.current = null;
      }
      ps1Audio.stopMenuMusic();
      engine.dispose();
      engineRef.current = null;
    };
  }, [applySaveUpdate, pushToast]);

  const handlePresetChange = (preset: RenderPreset) => {
    setRenderPreset(preset);
    engineRef.current?.setRenderPreset(preset);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    ps1Audio.setMuted(next);
  };

  const handleVolumeChange = (v: number) => {
    setVolume(v);
    setMuted(v <= 0.001);
    ps1Audio.setVolume(v);
  };

  const handleDifficultyChange = (d: DifficultyLevel) => {
    setDifficulty(d);
    engineRef.current?.setDifficulty(d);
  };

  const triggerMissionIntro = (operation: string, title: string, objective: string) => {
    if (introTimerRef.current !== null) {
      window.clearTimeout(introTimerRef.current);
    }
    setIntroBanner({ key: Date.now(), operation, title, objective });
    ps1Audio.playMissionIntroSting();
    introTimerRef.current = window.setTimeout(() => {
      setIntroBanner(null);
      introTimerRef.current = null;
    }, 4650);
  };

  const handleSaveCustomMap = (map: CustomMapData) => {
    setCustomMaps((prev) => {
      const next = [...prev.filter((m) => m.id !== map.id), map];
      saveLocalCustomMaps(next);
      return next;
    });
    setSelectedMapId(map.id);
    fetch('/api/maps', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(map),
    }).catch(() => {});
  };

  const handleDeleteCustomMap = (id: string) => {
    setCustomMaps((prev) => {
      const next = prev.filter((m) => m.id !== id);
      saveLocalCustomMaps(next);
      return next;
    });
    if (selectedMapId === id) setSelectedMapId('trench');
  };

  const handleStartCampaign = (missionIdx?: number) => {
    engineRef.current?.setDifficulty(difficulty);
    setCampaignSavedFlash(false);
    if (missionIdx !== undefined && missionIdx >= 0) {
      const mDef = CAMPAIGN_MISSIONS[missionIdx];
      const mapData = BUILT_IN_MAPS.find((m) => m.id === mDef.mapId) ?? BUILT_IN_MAPS[0];
      engineRef.current?.startCampaignMission(missionIdx, mapData);
      triggerMissionIntro(mDef.operation, mDef.title, mDef.objectiveLabel);
    } else if (selectedMap.builtIn) {
      const savedCp = saveRef.current.savedCampaign;
      const nextIdx = CAMPAIGN_MISSIONS.findIndex((m) => !clearedMissions.includes(m.id));
      const idx =
        savedCp && savedCp.missionIndex >= 0 && savedCp.missionIndex < CAMPAIGN_MISSIONS.length
          ? savedCp.missionIndex
          : nextIdx >= 0
            ? nextIdx
            : 0;
      const startWave =
        savedCp && savedCp.missionIndex === idx ? savedCp.wave : 1;
      const mDef = CAMPAIGN_MISSIONS[idx];
      const mapData = BUILT_IN_MAPS.find((m) => m.id === mDef.mapId) ?? BUILT_IN_MAPS[0];
      engineRef.current?.startCampaignMission(idx, mapData, startWave);
      triggerMissionIntro(mDef.operation, mDef.title, mDef.objectiveLabel);
    } else {
      engineRef.current?.startCampaignMission(-1, selectedMap);
      triggerMissionIntro('Custom Sector', selectedMap.name, selectedMap.brief);
    }
  };

  const handleStartSplitScreen = () => {
    setShowSplitSetup(false);
    engineRef.current?.startSplitScreen(selectedMap, splitMode, splitOrient);
  };

  const handleJoinMp = (
    ws: WebSocket,
    selfId: string,
    mapData: CustomMapData,
    spawn: { x: number; z: number },
    players: RemotePlayerState[],
    splitOptions?: {
      selfId2: string;
      spawn2: { x: number; z: number };
      orientation: SplitOrientation;
    },
  ) => {
    setShowMpLobby(false);
    if (splitOptions) setSplitOrient(splitOptions.orientation);
    engineRef.current?.joinMultiplayerSession(ws, selfId, mapData, spawn, players, splitOptions);
  };

  const inGame = Boolean(snap && snap.mode !== 'menu');

  // Boot "Loading..." screen before revealing the main menu
  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setBootFading(true), 1850);
    const doneTimer = window.setTimeout(() => setShowBootLoader(false), 2350);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  // Play suspenseful looping music while on the main menu (unlock on first gesture if autoplay blocked)
  useEffect(() => {
    if (inGame) {
      ps1Audio.stopMenuMusic();
      return;
    }
    ps1Audio.startMenuMusic();
    const unlockAndPlay = () => {
      ps1Audio.startMenuMusic();
    };
    window.addEventListener('pointerdown', unlockAndPlay, { passive: true });
    window.addEventListener('keydown', unlockAndPlay);
    return () => {
      window.removeEventListener('pointerdown', unlockAndPlay);
      window.removeEventListener('keydown', unlockAndPlay);
    };
  }, [inGame]);

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0e1112]">
      {/* Boot Loading Screen */}
      {showBootLoader && (
        <div
          className={`fixed inset-0 z-[60] bg-black flex flex-col items-center justify-center p-6 transition-opacity duration-500 ${
            bootFading ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <div className="text-center max-w-md w-full space-y-5">
            <div className="text-xs tracking-[0.35em] text-[#8d9c7a] uppercase">
              Shadow Protocol
            </div>
            <h1 className="text-3xl md:text-5xl text-[#f0f4f0] tracking-wider uppercase">
              Delta Force 1
            </h1>
            <div className="w-full h-1.5 bg-[#1b201e] border border-[#3a453e] overflow-hidden">
              <div className="h-full bg-[#a3b18a] boot-progress-fill" />
            </div>
            <div className="text-sm tracking-[0.28em] text-[#a3b18a] uppercase boot-pulse">
              Loading...
            </div>
          </div>
        </div>
      )}

      {/* Isolated Full-Viewport WebGL PS1/PS2 Canvas */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Subtle atmospheric vignette & optional CRT scanlines */}
      <div className="absolute inset-0 vignette-overlay z-10" />
      {scanlines && <div className="absolute inset-0 crt-scanlines z-10 opacity-65" />}

      {/* ================= MENU SCREEN ================= */}
      {!inGame && (
        <div className="absolute inset-0 z-20 flex flex-col justify-between p-6 md:p-10 bg-gradient-to-r from-[#1a2024]/72 via-[#1a2024]/28 to-transparent">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="font-aggressive text-xl text-[#f0f4f0] drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)]">
                DELTA FORCE 1 : SHADOW PROTOCOL
              </span>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap justify-end">
              <div className="flex items-center gap-2 border border-[#594f2a] bg-[#1a1912]/88 px-2.5 py-1 text-[11px] text-[#e6c35a]">
                <Coins className="w-3.5 h-3.5" />
                <span>{save.dCoins} D</span>
                <span className="text-[#6d6856]">|</span>
                <span className="text-[#b8cca8]">Lv.{levelInfo.level} {levelInfo.rank}</span>
              </div>
              <div className="flex items-center border border-[#4a5454] bg-[#14191b]/82">
                {RENDER_PRESETS.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => handlePresetChange(r.id)}
                    className={`px-2.5 py-1 text-[11px] font-mono-tech whitespace-nowrap cursor-pointer ${
                      renderPreset === r.id
                        ? 'bg-[#2a332d] text-[#e6ece6]'
                        : 'text-[#9aa49e] hover:text-white'
                    }`}
                  >
                    {r.id.toUpperCase()}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setScanlines((s) => !s)}
                className={`px-2.5 py-1 text-[11px] font-mono-tech border cursor-pointer whitespace-nowrap ${
                  scanlines
                    ? 'border-[#64726a] bg-[#1d2422]/85 text-[#dce2dc]'
                    : 'border-[#3d4745] bg-[#14191b]/80 text-[#949d97]'
                }`}
              >
                CRT {scanlines ? 'On' : 'Off'}
              </button>
              <button
                onClick={handleToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="p-1.5 border border-[#4a5454] bg-[#14191b]/82 text-[#cfd6d0] hover:text-white cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Center-Left Hero Menu */}
          <div className="max-w-xl space-y-6">
            <div>
              <h1 className="font-aggressive text-5xl md:text-6xl text-[#f4f7f4] leading-[0.98] drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)]">
                Delta Force 1 :<br />Shadow Protocol
              </h1>
              <p className="mt-3 text-sm text-[#e6ece8] font-medium leading-relaxed max-w-md drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
                {selectedMap.brief}
              </p>
            </div>

            {/* Primary Mode Buttons */}
            <div className="grid grid-cols-2 gap-2.5 max-w-md">
              <button
                onClick={() => setShowCampaignSelect(true)}
                className="col-span-2 py-3 px-5 text-left bg-[#a3b18a] text-[#111512] hover:bg-[#b8c99d] text-xl tracking-wider uppercase cursor-pointer transition-colors"
              >
                {t.campaign}
              </button>
              <button
                onClick={() => setShowMpLobby(true)}
                className="py-2.5 px-4 text-left bg-[#161c1d]/90 border border-[#4e5955] text-[#eef2ee] hover:border-[#a3b18a] text-sm font-bold uppercase tracking-wide cursor-pointer"
              >
                {t.multiplayer}
              </button>
              <button
                onClick={() => setShowSplitSetup(true)}
                className="py-2.5 px-4 text-left bg-[#161c1d]/90 border border-[#4e5955] text-[#eef2ee] hover:border-[#a3b18a] text-sm font-bold uppercase tracking-wide cursor-pointer"
              >
                {t.splitScreen}
              </button>
              <button
                onClick={() => setShowEditor(true)}
                className="col-span-2 py-2 px-4 text-left bg-[#14191b]/88 border border-[#3e4845] text-[#d5ddd8] hover:text-white hover:border-[#a3b18a] text-sm uppercase tracking-wide cursor-pointer"
              >
                {t.mapEditor}
              </button>
              <button
                onClick={() => setShowArmory(true)}
                className="flex items-center gap-2 py-2 px-3 bg-[#14191b]/88 border border-[#3e4845] text-[#dce2dc] hover:border-[#a3b18a] text-xs uppercase cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 text-[#a3b18a]" /> Armory & Skins
              </button>
              <button
                onClick={() => setShowLeaderboard(true)}
                className="flex items-center gap-2 py-2 px-3 bg-[#14191b]/88 border border-[#3e4845] text-[#dce2dc] hover:border-[#e6c35a] text-xs uppercase cursor-pointer"
              >
                <Trophy className="w-3.5 h-3.5 text-[#e6c35a]" /> Leaderboard
              </button>
              <button
                onClick={() => setShowAchievements(true)}
                className="flex items-center gap-2 py-2 px-3 bg-[#14191b]/88 border border-[#3e4845] text-[#dce2dc] hover:border-[#a3b18a] text-xs uppercase cursor-pointer"
              >
                <Award className="w-3.5 h-3.5 text-[#a3b18a]" /> Achievements ({save.achievements.length})
              </button>
              <button
                onClick={() => setShowSaveFile(true)}
                className="flex items-center gap-2 py-2 px-3 bg-[#14191b]/88 border border-[#3e4845] text-[#dce2dc] hover:border-[#a3b18a] text-xs uppercase cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-[#9eb4c4]" /> Save File
              </button>
            </div>
          </div>

          {/* Bottom Controls Hint (no map select on main menu) */}
          <div className="flex items-end justify-end">
            <div className="text-[11px] text-[#e6ece8] drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
              WASD Move · Mouse Aim/Fire · RMB Scope · Shift Sprint · R Reload · 1-4 Weapons
            </div>
          </div>
        </div>
      )}

      {/* ================= ACTIVE GAMEPLAY HUD ================= */}
      {inGame && snap && (
        <div className="absolute inset-0 z-20 pointer-events-none">
          {/* Split-Screen Viewports (works both offline AND online multiplayer!) */}
          {snap.p2 ? (
            <div className="relative w-full h-full">
              {splitOrient === 'horizontal' ? (
                <>
                  <div className="relative w-full h-1/2 border-b-2 border-[#0b0e0f]">
                    <PlayerHud label="P1" player={snap.p1} blips={[]} compact />
                  </div>
                  <div className="relative w-full h-1/2">
                    <PlayerHud label="P2" player={snap.p2} blips={[]} compact />
                  </div>
                </>
              ) : (
                <div className="flex w-full h-full">
                  <div className="relative w-1/2 h-full border-r-2 border-[#0b0e0f]">
                    <PlayerHud label="P1" player={snap.p1} blips={[]} compact />
                  </div>
                  <div className="relative w-1/2 h-full">
                    <PlayerHud label="P2" player={snap.p2} blips={[]} compact />
                  </div>
                </div>
              )}

              {/* Split-Screen Quick Controls Bar */}
              <div className="pointer-events-auto absolute top-2 right-2 flex items-center gap-1.5">
                <button
                  onClick={() => {
                    const next = splitOrient === 'horizontal' ? 'vertical' : 'horizontal';
                    setSplitOrient(next);
                    engineRef.current?.setSplitOrientation(next);
                  }}
                  className="px-2 py-1 text-[11px] font-mono-tech bg-[#0e1211]/88 border border-[#3e4642] text-[#dce2dc] hover:bg-[#1e2422] cursor-pointer"
                >
                  {splitOrient === 'horizontal' ? 'Vertical Split' : 'Horizontal Split'}
                </button>
                <button
                  onClick={() => engineRef.current?.returnToMenu(selectedMap)}
                  className="px-2 py-1 text-[11px] font-mono-tech bg-[#0e1211]/88 border border-[#3e4642] text-[#dce2dc] hover:bg-[#2c1b18] cursor-pointer"
                >
                  Exit
                </button>
              </div>
            </div>
          ) : (
            /* Single Viewport HUD (Campaign / Online Multiplayer) */
            <PlayerHud player={snap.p1} blips={snap.blips} secretPrompt={snap.secretPrompt} />
          )}

          {/* Top-Center Mission / Multiplayer Strip */}
          {snap.mode === 'campaign' && snap.campaign && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-[#0e1211]/82 border border-[#3a4240] px-4 py-1.5 text-center">
              <div className="flex items-center justify-center gap-2 text-xs font-mono-tech text-[#e6b84c] tracking-wide">
                <span>{snap.campaign.missionTitle}</span>
                {snap.campaign.objectiveType && (
                  <span className="text-[10px] text-[#58d4e8] border border-[#58d4e8]/50 px-1.5 py-0.5 leading-none">
                    {OBJECTIVE_TYPE_LABELS[snap.campaign.objectiveType]}
                  </span>
                )}
              </div>
              <div className="text-[11px] font-mono-tech text-[#cfd6d0] mt-0.5">
                Wave {snap.campaign.wave}/{snap.campaign.totalWaves} · Hostiles: {snap.campaign.enemiesRemaining}
                {snap.campaign.objectivesTotal > 0 &&
                  ` · Objectives: ${snap.campaign.objectivesDone}/${snap.campaign.objectivesTotal}`}
              </div>
            </div>
          )}

          {snap.mode === 'multiplayer' && (() => {
            const myTeam = snap.mpPlayers.find((p) => p.id === snap.mpSelfId)?.team;
            return (
              <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-[#0e1211]/85 border border-[#3a4240] px-4 py-1.5 text-center font-mono-tech">
                <div className="flex items-center justify-center gap-3 text-xs">
                  <span className="text-[#7aaee0]">ALPHA {snap.mpTeamScores?.alpha ?? 0}</span>
                  <span className="text-[#8d9690]">{formatClock(snap.mpTimeLeft ?? 0)}</span>
                  <span className="text-[#df7e6f]">{snap.mpTeamScores?.bravo ?? 0} BRAVO</span>
                </div>
                <div className="text-[11px] text-[#9aa49e] mt-0.5">
                  {myTeam ? `${myTeam.toUpperCase()} · ` : ''}K {snap.p1.kills} · D {snap.p1.deaths} · First to{' '}
                  {snap.mpKillLimit ?? 30} · Hold Tab
                </div>
              </div>
            );
          })()}

          {/* Kill Feed (Top Right) */}
          {snap.mode !== 'splitscreen' && snap.killFeed.length > 0 && (
            <div className="absolute top-4 right-4 flex flex-col items-end gap-1">
              {snap.killFeed.slice(0, 4).map((kf) => (
                <div
                  key={kf.id}
                  className="bg-[#0e1211]/82 border border-[#323a39] px-2.5 py-0.5 text-[11px] font-mono-tech text-[#d8ddd8]"
                >
                  <span className="text-[#a3b18a]">{kf.killer}</span>
                  <span className="text-[#7c8580] mx-1.5">[{kf.weapon}]</span>
                  <span className="text-[#d46552]">{kf.victim}</span>
                </div>
              ))}
            </div>
          )}

          {/* PS1 Codec Radio Dialogue */}
          {snap.activeDialogue && (
            <div className="absolute bottom-24 left-1/2 -translate-x-1/2 w-[min(92vw,540px)] flex justify-center">
              <CodecDialogue line={snap.activeDialogue} mouthOpen={mouthOpen} />
            </div>
          )}

          {/* Multiplayer Team Scoreboard (Tab) */}
          {snap.mode === 'multiplayer' && showScoreboard && (() => {
            const alpha = [...snap.mpPlayers]
              .filter((pl) => pl.team === 'alpha')
              .sort((a, b) => b.kills - a.kills);
            const bravo = [...snap.mpPlayers]
              .filter((pl) => pl.team === 'bravo')
              .sort((a, b) => b.kills - a.kills);
            return (
              <div className="absolute inset-0 flex items-center justify-center bg-black/55">
                <div className="w-full max-w-2xl bg-[#111617]/95 border border-[#444e49] p-4 font-mono-tech">
                  <div className="flex justify-between text-xs text-[#8d9690] border-b border-[#2a3330] pb-2 mb-3">
                    <span>{snap.mapName}</span>
                    <span>Team Scoreboard</span>
                  </div>
                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <div className="flex justify-between text-[#7aaee0] border-b border-[#243240] pb-1 mb-1.5">
                        <span>ALPHA ({alpha.length})</span>
                        <span>{snap.mpTeamScores?.alpha ?? 0}</span>
                      </div>
                      <div className="space-y-1">
                        {alpha.length === 0 ? (
                          <div className="text-[#6b7570]">Waiting for players...</div>
                        ) : (
                          alpha.map((pl) => (
                            <div key={pl.id} className="flex items-center justify-between text-[#dce2dc]">
                              <span>
                                {pl.name} {pl.id === snap.mpSelfId ? '(You)' : ''}
                              </span>
                              <span className="text-[#7aaee0]">
                                {pl.kills}K / {pl.deaths}D
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-[#df7e6f] border-b border-[#3d2622] pb-1 mb-1.5">
                        <span>BRAVO ({bravo.length})</span>
                        <span>{snap.mpTeamScores?.bravo ?? 0}</span>
                      </div>
                      <div className="space-y-1">
                        {bravo.length === 0 ? (
                          <div className="text-[#6b7570]">Waiting for players...</div>
                        ) : (
                          bravo.map((pl) => (
                            <div key={pl.id} className="flex items-center justify-between text-[#dce2dc]">
                              <span>
                                {pl.name} {pl.id === snap.mpSelfId ? '(You)' : ''}
                              </span>
                              <span className="text-[#df7e6f]">
                                {pl.kills}K / {pl.deaths}D
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Pause Overlay */}
          {snap.paused && !snap.campaign?.complete && !snap.campaign?.failed && !snap.splitWinner && (
            <div className="pointer-events-auto absolute inset-0 bg-[#0a0d0e]/78 flex items-center justify-center p-4">
              <div className="w-full max-w-sm bg-[#131819] border border-[#3a4240] p-6 space-y-4">
                <h2 className="text-3xl text-[#e6ece6]">{t.paused}</h2>
                <div className="text-xs text-[#9aa49e] space-y-1 border-y border-[#29302f] py-3">
                  <div>WASD Move · Mouse Aim / Fire · RMB Scope</div>
                  <div>Shift Sprint · C Crouch · Space Jump · R Reload</div>
                  <div>1–4 Switch Weapons · Q/E Turn (No-Mouse Fallback)</div>
                  {snap.p2 && (
                    <div className="text-[#c9a66b] pt-1">
                      P2: Arrows Move · J/L Turn · I/K Pitch · Enter Fire · U Reload · O Weapon
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    onClick={() => {
                      setCampaignSavedFlash(false);
                      engineRef.current?.resumeGame();
                    }}
                    className="py-2.5 bg-[#a3b18a] text-[#111512] text-sm hover:bg-[#b6c59c] cursor-pointer"
                  >
                    {t.resume}
                  </button>
                  {snap.mode === 'campaign' && snap.campaign && snap.campaign.missionIndex >= 0 && (
                    <button
                      onClick={() => {
                        const mIdx = snap.campaign!.missionIndex;
                        const wave = snap.campaign!.wave;
                        applySaveUpdate((prev) => ({
                          ...prev,
                          savedCampaign: { missionIndex: mIdx, wave, savedAt: Date.now() },
                        }));
                        setCampaignSavedFlash(true);
                        pushToast('Campaign Progress Saved!');
                      }}
                      className="py-2 border border-[#a3b18a]/70 text-[#dce8cf] bg-[#1f291e] text-sm hover:bg-[#2a3828] cursor-pointer"
                    >
                      {campaignSavedFlash ? 'Campaign Saved!' : 'Save Campaign'}
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setCampaignSavedFlash(false);
                      setIntroBanner(null);
                      engineRef.current?.returnToMenu(selectedMap);
                    }}
                    className="py-2 border border-[#3e4845] text-[#cfd6d0] text-sm hover:bg-[#222929] cursor-pointer"
                  >
                    {t.returnMenu}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Campaign Complete / Failed */}
          {snap.campaign && (snap.campaign.complete || snap.campaign.failed) && (
            <div className="pointer-events-auto absolute inset-0 bg-[#0a0d0e]/82 flex items-center justify-center p-4">
              <div className="w-full max-w-sm bg-[#131819] border border-[#4a554f] p-6 text-center space-y-4">
                <h2 className="text-4xl text-[#e6ece6]">
                  {snap.campaign.complete ? t.sectorCleared : t.squadDown}
                </h2>
                <div className="text-xs text-[#9aa49e]">
                  {snap.campaign.missionTitle} · Eliminations: {snap.p1.kills}
                </div>
                <div className="flex flex-col gap-2 pt-2">
                  {snap.campaign.complete &&
                    snap.campaign.missionIndex >= 0 &&
                    snap.campaign.missionIndex < CAMPAIGN_MISSIONS.length - 1 && (
                      <button
                        onClick={() => handleStartCampaign(snap.campaign!.missionIndex + 1)}
                        className="py-2.5 bg-[#a3b18a] text-[#111512] text-sm hover:bg-[#b6c59c] cursor-pointer"
                      >
                        {t.nextMission}
                      </button>
                    )}
                  <button
                    onClick={() => handleStartCampaign(snap.campaign!.missionIndex)}
                    className="py-2 border border-[#444e49] text-[#dce2dc] text-sm hover:bg-[#222929] cursor-pointer"
                  >
                    {t.replayMission}
                  </button>
                  <button
                    onClick={() => {
                      setIntroBanner(null);
                      engineRef.current?.returnToMenu(selectedMap);
                    }}
                    className="py-2 border border-[#323a39] text-[#9aa49e] text-sm hover:text-white cursor-pointer"
                  >
                    {t.menu}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Split-Screen / MP Match Winner */}
          {(snap.splitWinner || snap.mpWinner) && (
            <div className="pointer-events-auto absolute inset-0 bg-[#0a0d0e]/80 flex items-center justify-center p-4">
              <div className="w-full max-w-sm bg-[#131819] border border-[#4a554f] p-6 text-center space-y-4">
                <h2 className="font-display text-4xl font-semibold text-[#e6ece6]">
                  {snap.splitWinner ?? snap.mpWinner} Wins
                </h2>
                <button
                  onClick={() => engineRef.current?.returnToMenu(selectedMap)}
                  className="w-full py-2.5 bg-[#a3b18a] text-[#111512] font-semibold text-sm hover:bg-[#b6c59c] cursor-pointer"
                >
                  Return to Menu
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Split-Screen Setup Modal */}
      {showSplitSetup && (
        <div className="fixed inset-0 z-40 bg-[#0b0e0f]/92 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#131819] border border-[#3a4240] p-6 space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#e6ece6]">
              Classic Split-Screen
            </h2>
            <div className="space-y-3 text-xs">
              <div>
                <div className="text-[#8d9690] mb-1">Mode</div>
                <div className="grid grid-cols-2 gap-2">
                  {(['versus', 'coop'] as SplitSubMode[]).map((m) => (
                    <button
                      key={m}
                      onClick={() => setSplitMode(m)}
                      className={`py-2 border cursor-pointer capitalize ${
                        splitMode === m
                          ? 'bg-[#2a332d] border-[#a3b18a] text-white'
                          : 'bg-[#171c1d] border-[#323a39] text-[#9aa49e]'
                      }`}
                    >
                      {m === 'versus' ? 'Versus (1v1 + Bots)' : 'Co-op Survival'}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-[#8d9690] mb-1">Screen Layout</div>
                <div className="grid grid-cols-2 gap-2">
                  {(['horizontal', 'vertical'] as SplitOrientation[]).map((o) => (
                    <button
                      key={o}
                      onClick={() => setSplitOrient(o)}
                      className={`py-2 border cursor-pointer capitalize ${
                        splitOrient === o
                          ? 'bg-[#2a332d] border-[#a3b18a] text-white'
                          : 'bg-[#171c1d] border-[#323a39] text-[#9aa49e]'
                      }`}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              </div>
              <div className="font-mono-tech text-[11px] text-[#9aa49e] bg-[#0f1314] border border-[#2a3230] p-2.5 space-y-1">
                <div>Player 1: WASD · Mouse or Q/E · G or Click Fire · R Reload</div>
                <div>Player 2: Arrows · J/L Turn · I/K Pitch · Enter Fire · U Reload · O Weapon</div>
              </div>
            </div>
            <div className="flex flex-col gap-2 pt-1">
              <div className="flex gap-2">
                <button
                  onClick={handleStartSplitScreen}
                  className="flex-1 py-2.5 bg-[#a3b18a] text-[#111512] font-semibold text-sm hover:bg-[#b6c59c] cursor-pointer"
                >
                  Local Split-Screen
                </button>
                <button
                  onClick={() => {
                    setShowSplitSetup(false);
                    setMpInitialSplit(true);
                    setShowMpLobby(true);
                  }}
                  className="flex-1 py-2.5 bg-[#2a332d] border border-[#a3b18a] text-[#eef2ee] font-semibold text-sm hover:bg-[#38453c] cursor-pointer"
                >
                  Play Online (2P)
                </button>
              </div>
              <button
                onClick={() => setShowSplitSetup(false)}
                className="w-full py-2 border border-[#3a4240] text-[#cfd6d0] text-sm hover:bg-[#222929] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Map Editor Modal */}
      {showEditor && (
        <MapEditor
          customMaps={customMaps}
          onSaveMap={handleSaveCustomMap}
          onDeleteMap={handleDeleteCustomMap}
          onPlayMap={(m) => {
            handleSaveCustomMap(m);
            setShowEditor(false);
            engineRef.current?.startCampaignMission(-1, m);
          }}
          onClose={() => setShowEditor(false)}
        />
      )}

      {/* Cinematic Mission Title Fade-In / Fade-Out Overlay */}
      {introBanner && inGame && (
        <div
          key={introBanner.key}
          className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center bg-black mission-backdrop-fade"
        >
          <div className="text-center px-6 max-w-2xl mission-title-fade">
            <div className="text-xs md:text-sm tracking-[0.28em] text-[#a3b18a] uppercase mb-2">
              {introBanner.operation}
            </div>
            <div className="text-4xl md:text-6xl text-[#f2f5f0] tracking-wider uppercase drop-shadow-[0_4px_14px_rgba(0,0,0,0.9)]">
              {introBanner.title}
            </div>
            <div className="mt-3 h-px w-48 mx-auto bg-[#a3b18a]/60" />
            <div className="mt-3 text-xs md:text-sm text-[#cfd6d0] tracking-wide">
              {introBanner.objective}
            </div>
          </div>
        </div>
      )}

      {/* Campaign Settings Menu (Volume, Difficulty, Language only — no mission titles) */}
      {showCampaignSelect && (
        <CampaignSelect
          volume={volume}
          difficulty={difficulty}
          language={language}
          hasProgress={clearedMissions.length > 0}
          onVolumeChange={handleVolumeChange}
          onDifficultyChange={handleDifficultyChange}
          onLanguageChange={setLanguage}
          onStart={() => {
            setShowCampaignSelect(false);
            handleStartCampaign();
          }}
          onClose={() => setShowCampaignSelect(false)}
        />
      )}

      {/* Online Multiplayer Lobby Modal */}
      {showMpLobby && (
        <MultiplayerLobby
          allMaps={allMaps}
          initialSplitScreen={mpInitialSplit}
          defaultCallsign={save.callsign}
          equippedSkinId={save.equippedSkin}
          equippedGunSkinId={save.equippedGunSkin}
          onJoinSuccess={handleJoinMp}
          onClose={() => {
            setShowMpLobby(false);
            setMpInitialSplit(false);
          }}
        />
      )}

      {/* Armory & Skins Modal */}
      {showArmory && (
        <ArmoryModal
          save={save}
          onEquipSkin={(id) => applySaveUpdate((prev) => ({ ...prev, equippedSkin: id }))}
          onEquipGunSkin={(id) => applySaveUpdate((prev) => ({ ...prev, equippedGunSkin: id }))}
          onBuySkin={(id, cost) =>
            applySaveUpdate((prev) => {
              if (prev.dCoins < cost) return prev;
              return {
                ...prev,
                dCoins: prev.dCoins - cost,
                unlockedSkins: Array.from(new Set([...prev.unlockedSkins, id])),
                equippedSkin: id,
              };
            })
          }
          onBuyGunSkin={(id, cost) =>
            applySaveUpdate((prev) => {
              if (prev.dCoins < cost) return prev;
              return {
                ...prev,
                dCoins: prev.dCoins - cost,
                unlockedGunSkins: Array.from(new Set([...prev.unlockedGunSkins, id])),
                equippedGunSkin: id,
              };
            })
          }
          onClose={() => setShowArmory(false)}
        />
      )}

      {/* Global Leaderboard Modal */}
      {showLeaderboard && (
        <LeaderboardModal
          save={save}
          signedInUser={signedInUser}
          onSignIn={() => void signInWithGoogle().catch(() => {})}
          onSyncNow={() => {
            if (auth.currentUser) {
              void writeCloudSave(auth.currentUser.uid, saveRef.current).catch(() => {});
            }
          }}
          onClose={() => setShowLeaderboard(false)}
        />
      )}

      {/* Achievements & Secrets Modal */}
      {showAchievements && (
        <AchievementsModal save={save} onClose={() => setShowAchievements(false)} />
      )}

      {/* Save File & Cloud Sync Modal */}
      {showSaveFile && (
        <SaveFileModal
          save={save}
          signedInUser={signedInUser}
          onUpdateCallsign={(callsign) => applySaveUpdate((prev) => ({ ...prev, callsign }))}
          onImportSave={(data) => {
            setSave(data);
            persistSaveData(data);
            saveClearedMissions(data.clearedMissions);
            scheduleCloudSync(data);
            pushToast('Save file imported.');
          }}
          onSignIn={() => void signInWithGoogle().catch(() => {})}
          onSignOut={() => void signOutAccount()}
          onSyncCloud={() => {
            if (auth.currentUser) {
              void writeCloudSave(auth.currentUser.uid, saveRef.current).catch(() => {});
            }
          }}
          onClose={() => setShowSaveFile(false)}
        />
      )}

      {/* Secret Door Keypad Modal (Code 2877 -> White Padded Room) */}
      {keypadPrompt && (
        <KeypadModal
          label={keypadPrompt.label}
          expectedCode="2877"
          onSuccess={() => {
            const id = keypadPrompt.id;
            setKeypadPrompt(null);
            engineRef.current?.unlockSecretDoor(id);
          }}
          onCancel={() => {
            setKeypadPrompt(null);
            engineRef.current?.setPaused(false);
          }}
        />
      )}

      {/* Live Unlock / Reward Toast Stack */}
      {toasts.length > 0 && (
        <div className="pointer-events-none fixed top-16 right-4 z-50 flex flex-col gap-2 max-w-xs">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="bg-[#121914]/95 border border-[#a3b18a] px-3.5 py-2 text-xs text-[#e8f0e4] shadow-lg"
            >
              {toast.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
