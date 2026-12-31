import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { CustomMapData, RemotePlayerState, RoomSummary, SplitOrientation } from '../game/types';

interface MultiplayerLobbyProps {
  allMaps: CustomMapData[];
  initialSplitScreen?: boolean;
  defaultCallsign?: string;
  equippedSkinId?: string;
  equippedGunSkinId?: string;
  onJoinSuccess: (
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
  ) => void;
  onClose: () => void;
}

export function MultiplayerLobby({
  allMaps,
  initialSplitScreen = false,
  defaultCallsign = 'VANCE_01',
  equippedSkinId = 'delta_olive',
  equippedGunSkinId = 'standard',
  onJoinSuccess,
  onClose,
}: MultiplayerLobbyProps) {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [playerName, setPlayerName] = useState(defaultCallsign);
  const [player2Name, setPlayer2Name] = useState('VANCE_02');
  const [splitScreen, setSplitScreen] = useState(initialSplitScreen);
  const [splitOrientation, setSplitOrientation] = useState<SplitOrientation>('horizontal');
  const [roomName, setRoomName] = useState('');
  const [selectedMapId, setSelectedMapId] = useState(allMaps[0]?.id ?? 'trench');
  const [joinCode, setJoinCode] = useState('');
  const [connecting, setConnecting] = useState(false);

  const fetchRooms = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/rooms');
      if (!res.ok) throw new Error('Unable to load server list.');
      const data = await res.json();
      setRooms(data.rooms ?? []);
    } catch {
      setError('Could not reach multiplayer server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchRooms();
  }, [fetchRooms]);

  const openSocket = (payload: Record<string, unknown>) => {
    setConnecting(true);
    setError('');
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${window.location.host}/ws`);
    ws.onopen = () => {
      ws.send(JSON.stringify(payload));
    };
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === 'joined') {
          setConnecting(false);
          const splitOpts =
            msg.playerId2 && msg.spawn2
              ? {
                  selfId2: String(msg.playerId2),
                  spawn2: msg.spawn2 as { x: number; z: number },
                  orientation: splitOrientation,
                }
              : undefined;
          onJoinSuccess(ws, msg.playerId, msg.mapData, msg.spawn, msg.players ?? [], splitOpts);
        } else if (msg.type === 'error') {
          setConnecting(false);
          setError(msg.message || 'Connection rejected.');
          ws.close();
        }
      } catch {
        setConnecting(false);
      }
    };
    ws.onerror = () => {
      setConnecting(false);
      setError('WebSocket connection failed.');
    };
  };

  const handleCreate = () => {
    const map = allMaps.find((m) => m.id === selectedMapId) ?? allMaps[0];
    openSocket({
      type: 'create',
      name: playerName.trim() || 'OPERATIVE',
      name2: player2Name.trim() || 'OPERATIVE_P2',
      splitScreen,
      roomName: roomName.trim() || `${map.name} Match`,
      mapId: map.id,
      customMap: map.builtIn ? undefined : map,
      skinId: equippedSkinId,
      gunSkinId: equippedGunSkinId,
    });
  };

  const handleJoin = (roomId: string) => {
    openSocket({
      type: 'join',
      roomId: roomId.trim().toUpperCase(),
      name: playerName.trim() || 'OPERATIVE',
      name2: player2Name.trim() || 'OPERATIVE_P2',
      splitScreen,
      skinId: equippedSkinId,
      gunSkinId: equippedGunSkinId,
    });
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#0b0e0f]/94 flex items-center justify-center p-5">
      <div className="w-full max-w-4xl bg-[#131718] border border-[#323a39] flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#29302f]">
          <h2 className="font-display text-2xl font-semibold tracking-wide text-[#e0e6e0]">
            Online Multiplayer
          </h2>
          <button
            onClick={onClose}
            aria-label="Close lobby"
            className="p-1 text-[#8d9690] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1.2fr_1fr] divide-y md:divide-y-0 md:divide-x divide-[#29302f] overflow-y-auto">
          {/* Room Browser */}
          <div className="p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#8d9690]">Active Rooms</span>
              <button
                onClick={fetchRooms}
                className="flex items-center gap-1.5 text-xs text-[#a3b18a] hover:underline cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" /> Refresh
              </button>
            </div>

            {error && (
              <div className="text-xs text-[#e07b67] bg-[#2a1714] border border-[#5e2a22] px-3 py-2">
                {error}
              </div>
            )}

            <div className="space-y-2 min-h-[180px]">
              {loading ? (
                <div className="text-xs text-[#7c8580] py-6">Loading rooms...</div>
              ) : rooms.length === 0 ? (
                <div className="text-xs text-[#7c8580] py-6">No active rooms yet. Create one on the right.</div>
              ) : (
                rooms.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-3 bg-[#181d1e] border border-[#2c3433] px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#e0e6e0] truncate">{r.name}</div>
                      <div className="text-xs text-[#8a938d] font-mono-tech">
                        {r.id} · {r.mapName}
                        {r.hasCustomMap ? ' (Custom)' : ''} · {r.players}/{r.maxPlayers} ·{' '}
                        <span className="text-[#7aaee0]">A:{r.teamCounts?.alpha ?? 0}</span> vs{' '}
                        <span className="text-[#df7e6f]">B:{r.teamCounts?.bravo ?? 0}</span>
                      </div>
                    </div>
                    <button
                      disabled={connecting}
                      onClick={() => handleJoin(r.id)}
                      className="px-3 py-1.5 text-xs font-semibold bg-[#2e3a32] text-[#dce6dd] hover:bg-[#3c4d41] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      Join
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-[#262d2c]">
              <input
                type="text"
                placeholder="Room code"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                className="flex-1 bg-[#181d1e] border border-[#323a39] px-2.5 py-1.5 text-xs font-mono-tech text-white focus:outline-none focus:border-[#a3b18a]"
              />
              <button
                disabled={!joinCode.trim() || connecting}
                onClick={() => handleJoin(joinCode)}
                className="px-3.5 py-1.5 text-xs border border-[#3e4845] text-[#d8ddd8] hover:bg-[#222929] disabled:opacity-40 cursor-pointer"
              >
                Join Code
              </button>
            </div>
          </div>

          {/* Create Room */}
          <div className="p-5 flex flex-col gap-3.5">
            <span className="text-xs font-medium text-[#8d9690]">Create Room</span>
            <div>
              <label className="block text-xs text-[#8d9690] mb-1">Callsign</label>
              <input
                type="text"
                maxLength={16}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                className="w-full bg-[#181d1e] border border-[#323a39] px-2.5 py-1.5 text-sm font-mono-tech text-white focus:outline-none focus:border-[#a3b18a]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#8d9690] mb-1">Room Title</label>
              <input
                type="text"
                maxLength={28}
                placeholder="Overcast TDM"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                className="w-full bg-[#181d1e] border border-[#323a39] px-2.5 py-1.5 text-sm text-white focus:outline-none focus:border-[#a3b18a]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#8d9690] mb-1.5">Select Map</label>
              <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-0.5">
                {allMaps.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMapId(m.id)}
                    className={`px-2.5 py-2 text-left border text-xs cursor-pointer transition-colors ${
                      selectedMapId === m.id
                        ? 'bg-[#2a332d] border-[#a3b18a] text-white'
                        : 'bg-[#181d1e] border-[#323a39] text-[#a5ada8] hover:border-[#56615a] hover:text-white'
                    }`}
                  >
                    <div className="truncate">{m.name}</div>
                    <div className="text-[10px] text-[#838d87] capitalize mt-0.5">
                      {m.theme}{m.builtIn ? '' : ' · Custom'}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[#b5bdb8] cursor-pointer">
              <input
                type="checkbox"
                checked={splitScreen}
                onChange={(e) => setSplitScreen(e.target.checked)}
                className="accent-[#a3b18a]"
              />
              Online Split-Screen (2 Players on this PC)
            </label>

            {splitScreen && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-[#8d9690] mb-1">P2 Callsign</label>
                  <input
                    type="text"
                    maxLength={16}
                    value={player2Name}
                    onChange={(e) => setPlayer2Name(e.target.value)}
                    className="w-full bg-[#181d1e] border border-[#323a39] px-2 py-1 text-xs text-white focus:outline-none focus:border-[#a3b18a]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#8d9690] mb-1">Layout</label>
                  <div className="grid grid-cols-2 gap-1">
                    {(['horizontal', 'vertical'] as SplitOrientation[]).map((o) => (
                      <button
                        key={o}
                        type="button"
                        onClick={() => setSplitOrientation(o)}
                        className={`py-1 text-[10px] border capitalize cursor-pointer ${
                          splitOrientation === o
                            ? 'bg-[#2a332d] border-[#a3b18a] text-white'
                            : 'bg-[#181d1e] border-[#323a39] text-[#9aa49e]'
                        }`}
                      >
                        {o === 'horizontal' ? 'Top/Bot' : 'Side'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="text-[11px] text-[#8d9690] bg-[#181d1e] border border-[#2c3433] px-2.5 py-2">
              Real players only (no bots). Teams are balanced automatically (Alpha vs Bravo).
            </div>

            <button
              disabled={connecting}
              onClick={handleCreate}
              className="mt-auto py-2.5 text-sm font-semibold bg-[#a3b18a] text-[#111512] hover:bg-[#b5c49b] disabled:opacity-50 cursor-pointer"
            >
              {connecting ? 'Connecting...' : 'Create & Deploy'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
