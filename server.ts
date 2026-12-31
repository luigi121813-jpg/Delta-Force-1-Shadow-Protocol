import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { BUILT_IN_MAPS, extractSpawns, validateMapData } from './src/game/maps.ts';
import type {
  CustomMapData,
  KillFeedEntry,
  RemotePlayerState,
  RoomSummary,
  TeamId,
  WeaponId,
} from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '2mb' }));

const PORT = Number(process.env.PORT) || 3000;
const KILL_LIMIT = 30;
const MATCH_DURATION = 600; // 10 minutes

// Shared server-stored custom maps (in-memory during session)
const serverCustomMaps = new Map<string, CustomMapData>();

interface RoomPlayer extends RemotePlayerState {
  ws: WebSocket;
  respawnTimer: number;
  joinedAt: number;
}

interface GameRoom {
  id: string;
  name: string;
  mapId: string;
  mapData: CustomMapData;
  players: Map<string, RoomPlayer>;
  teamScores: { alpha: number; bravo: number };
  killFeed: KillFeedEntry[];
  timeLeft: number;
  winner: string | null;
  resetTimer: number;
  lastTick: number;
}

const rooms = new Map<string, GameRoom>();
const TEAM_COLORS: Record<TeamId, string> = {
  alpha: '#6d9ed1',
  bravo: '#d16d5e',
};

function getMapById(id: string, supplied?: CustomMapData): CustomMapData {
  if (supplied && validateMapData(supplied)) {
    serverCustomMaps.set(supplied.id, supplied);
    return supplied;
  }
  const custom = serverCustomMaps.get(id);
  if (custom) return custom;
  return BUILT_IN_MAPS.find((m) => m.id === id) ?? BUILT_IN_MAPS[0];
}

function getTeamCounts(room: GameRoom): { alpha: number; bravo: number } {
  let alpha = 0;
  let bravo = 0;
  room.players.forEach((p) => {
    if (p.team === 'alpha') alpha++;
    else bravo++;
  });
  return { alpha, bravo };
}

function pickBalancedTeam(room: GameRoom): TeamId {
  const { alpha, bravo } = getTeamCounts(room);
  return alpha <= bravo ? 'alpha' : 'bravo';
}

function rebalanceTeams(room: GameRoom) {
  const alphaPlayers: RoomPlayer[] = [];
  const bravoPlayers: RoomPlayer[] = [];
  room.players.forEach((p) => {
    if (p.team === 'alpha') alphaPlayers.push(p);
    else bravoPlayers.push(p);
  });
  // Sort newest joiners last so we move the latest joiner(s) when evening out teams
  alphaPlayers.sort((a, b) => a.joinedAt - b.joinedAt);
  bravoPlayers.sort((a, b) => a.joinedAt - b.joinedAt);

  while (alphaPlayers.length - bravoPlayers.length >= 2) {
    const moved = alphaPlayers.pop()!;
    moved.team = 'bravo';
    moved.color = TEAM_COLORS.bravo;
    bravoPlayers.push(moved);
  }
  while (bravoPlayers.length - alphaPlayers.length >= 2) {
    const moved = bravoPlayers.pop()!;
    moved.team = 'alpha';
    moved.color = TEAM_COLORS.alpha;
    alphaPlayers.push(moved);
  }
}

function createRoom(name: string, mapId: string, suppliedMap?: CustomMapData): GameRoom {
  let id = Math.random().toString(36).slice(2, 6).toUpperCase();
  while (rooms.has(id)) {
    id = Math.random().toString(36).slice(2, 6).toUpperCase();
  }
  const mapData = getMapById(mapId, suppliedMap);
  const room: GameRoom = {
    id,
    name: name.trim().slice(0, 28) || `Sector ${id}`,
    mapId: mapData.id,
    mapData,
    players: new Map(),
    teamScores: { alpha: 0, bravo: 0 },
    killFeed: [],
    timeLeft: MATCH_DURATION,
    winner: null,
    resetTimer: 0,
    lastTick: Date.now(),
  };
  rooms.set(id, room);
  return room;
}

function randomSpawn(map: CustomMapData): { x: number; z: number } {
  const spawns = extractSpawns(map);
  const pick = spawns[Math.floor(Math.random() * spawns.length)];
  return {
    x: pick.x + (Math.random() - 0.5) * 1.4,
    z: pick.z + (Math.random() - 0.5) * 1.4,
  };
}

function sanitizePlayer(p: RoomPlayer): RemotePlayerState {
  return {
    id: p.id,
    name: p.name,
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: p.yaw,
    pitch: p.pitch,
    hp: p.hp,
    alive: p.alive,
    weapon: p.weapon,
    kills: p.kills,
    deaths: p.deaths,
    team: p.team,
    color: p.color,
    skinId: p.skinId,
    gunSkinId: p.gunSkinId,
  };
}

function broadcast(room: GameRoom, payload: Record<string, unknown>) {
  const msg = JSON.stringify(payload);
  room.players.forEach((p) => {
    if (p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(msg);
    }
  });
}

function getRoomSummaries(): RoomSummary[] {
  return Array.from(rooms.values()).map((r) => ({
    id: r.id,
    name: r.name,
    mapId: r.mapId,
    mapName: r.mapData.name,
    players: r.players.size,
    maxPlayers: 8,
    hasCustomMap: !r.mapData.builtIn,
    teamCounts: getTeamCounts(r),
  }));
}

// REST API endpoints
app.get('/api/rooms', (_req, res) => {
  res.json({ rooms: getRoomSummaries() });
});

app.get('/api/maps', (_req, res) => {
  res.json({ maps: Array.from(serverCustomMaps.values()) });
});

app.post('/api/maps', (req, res) => {
  if (!validateMapData(req.body)) {
    res.status(400).json({ error: 'Invalid map schema' });
    return;
  }
  const map: CustomMapData = {
    ...req.body,
    builtIn: false,
    updatedAt: Date.now(),
  };
  serverCustomMaps.set(map.id, map);
  res.json({ map });
});

// Pre-seed empty rooms on all 3 maps (no bots — real human players only)
createRoom('Trench Skirmish', 'trench');
createRoom('Fogged Town TDM', 'town');
createRoom('Sub-Level Bunker', 'bunker');

setInterval(() => {
  const now = Date.now();
  rooms.forEach((room) => {
    const dt = Math.min(0.1, (now - room.lastTick) / 1000);
    room.lastTick = now;

    if (room.players.size === 0) return;

    if (room.winner) {
      room.resetTimer -= dt;
      if (room.resetTimer <= 0) {
        room.winner = null;
        room.timeLeft = MATCH_DURATION;
        room.killFeed = [];
        room.teamScores = { alpha: 0, bravo: 0 };
        rebalanceTeams(room);
        room.players.forEach((p) => {
          p.kills = 0;
          p.deaths = 0;
          p.hp = 100;
          p.alive = true;
          const sp = randomSpawn(room.mapData);
          p.x = sp.x;
          p.z = sp.z;
        });
      }
    } else {
      room.timeLeft = Math.max(0, room.timeLeft - dt);
      if (room.timeLeft <= 0) {
        if (room.teamScores.alpha > room.teamScores.bravo) room.winner = 'ALPHA TEAM';
        else if (room.teamScores.bravo > room.teamScores.alpha) room.winner = 'BRAVO TEAM';
        else room.winner = 'DRAW';
        room.resetTimer = 8;
      }
    }

    // Update respawns
    room.players.forEach((p) => {
      if (!p.alive) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.alive = true;
          p.hp = 100;
          const sp = randomSpawn(room.mapData);
          p.x = sp.x;
          p.z = sp.z;
          if (p.ws.readyState === WebSocket.OPEN) {
            p.ws.send(JSON.stringify({ type: 'respawn', targetId: p.id, x: p.x, z: p.z }));
          }
        }
      }
    });

    broadcast(room, {
      type: 'state',
      players: Array.from(room.players.values()).map(sanitizePlayer),
      teamScores: room.teamScores,
      killFeed: room.killFeed.slice(0, 5),
      timeLeft: Math.ceil(room.timeLeft),
      winner: room.winner,
      killLimit: KILL_LIMIT,
    });
  });
}, 50);

function applyDamage(
  room: GameRoom,
  attacker: RoomPlayer,
  victim: RoomPlayer,
  damage: number,
  weaponName: string,
) {
  if (!victim.alive || room.winner) return;
  if (attacker.id !== victim.id && attacker.team === victim.team) return;

  victim.hp = Math.max(0, victim.hp - Math.min(100, Math.max(1, damage)));
  if (victim.ws.readyState === WebSocket.OPEN) {
    victim.ws.send(
      JSON.stringify({ type: 'damaged', targetId: victim.id, damage, fromX: attacker.x, fromZ: attacker.z }),
    );
  }
  if (victim.hp <= 0) {
    victim.alive = false;
    victim.deaths += 1;
    victim.respawnTimer = 3.2;
    if (attacker.id !== victim.id) {
      attacker.kills += 1;
      room.teamScores[attacker.team] += 1;
    }
    room.killFeed.unshift({
      id: Math.random().toString(36).slice(2, 8),
      killer: attacker.name,
      victim: victim.name,
      weapon: weaponName,
      time: Date.now(),
    });
    if (room.killFeed.length > 8) room.killFeed.pop();

    if (room.teamScores[attacker.team] >= KILL_LIMIT) {
      room.winner = attacker.team === 'alpha' ? 'ALPHA TEAM' : 'BRAVO TEAM';
      room.resetTimer = 8;
    }
  }
}

async function startServer() {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let joinedRoom: GameRoom | null = null;
    let playerId: string | null = null;
    let playerId2: string | null = null;

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'create' || type === 'join') {
        const playerName = String(msg.name || 'OPERATIVE').trim().slice(0, 16) || 'OPERATIVE';
        const isSplit = msg.splitScreen === true;
        const player2Name = String(msg.name2 || `${playerName.slice(0, 13)}_P2`).trim().slice(0, 16) || 'OPERATIVE_P2';

        if (type === 'create') {
          const roomName = String(msg.roomName || `${playerName}'s Sector`);
          const mapId = String(msg.mapId || 'trench');
          const suppliedMap = msg.customMap && validateMapData(msg.customMap) ? msg.customMap : undefined;
          joinedRoom = createRoom(roomName, mapId, suppliedMap);
        } else {
          const targetId = String(msg.roomId || '').toUpperCase();
          joinedRoom = rooms.get(targetId) ?? null;
          if (!joinedRoom) {
            ws.send(JSON.stringify({ type: 'error', message: 'Room not found.' }));
            return;
          }
        }

        playerId = `p-${Math.random().toString(36).slice(2, 9)}`;
        const sp = randomSpawn(joinedRoom.mapData);
        const team1 = pickBalancedTeam(joinedRoom);
        const player: RoomPlayer = {
          id: playerId,
          name: playerName,
          x: sp.x,
          y: 0,
          z: sp.z,
          yaw: 0,
          pitch: 0,
          hp: 100,
          alive: true,
          weapon: 'm4',
          kills: 0,
          deaths: 0,
          team: team1,
          color: TEAM_COLORS[team1],
          skinId: typeof msg.skinId === 'string' ? msg.skinId.slice(0, 40) : 'delta_olive',
          gunSkinId: typeof msg.gunSkinId === 'string' ? msg.gunSkinId.slice(0, 40) : 'standard',
          respawnTimer: 0,
          joinedAt: Date.now(),
          ws,
        };
        joinedRoom.players.set(playerId, player);

        let sp2: { x: number; z: number } | undefined;
        if (isSplit) {
          playerId2 = `p-${Math.random().toString(36).slice(2, 9)}`;
          sp2 = randomSpawn(joinedRoom.mapData);
          if (Math.hypot(sp2.x - sp.x, sp2.z - sp.z) < 2) {
            sp2 = { x: sp.x + 3.2, z: sp.z + 2.4 };
          }
          const team2 = pickBalancedTeam(joinedRoom);
          const player2: RoomPlayer = {
            id: playerId2,
            name: player2Name,
            x: sp2.x,
            y: 0,
            z: sp2.z,
            yaw: 0,
            pitch: 0,
            hp: 100,
            alive: true,
            weapon: 'm4',
            kills: 0,
            deaths: 0,
            team: team2,
            color: TEAM_COLORS[team2],
            respawnTimer: 0,
            joinedAt: Date.now() + 1,
            ws,
          };
          joinedRoom.players.set(playerId2, player2);
        }

        rebalanceTeams(joinedRoom);

        ws.send(
          JSON.stringify({
            type: 'joined',
            playerId,
            playerId2,
            roomId: joinedRoom.id,
            roomName: joinedRoom.name,
            mapData: joinedRoom.mapData,
            spawn: sp,
            spawn2: sp2,
            teamScores: joinedRoom.teamScores,
            killLimit: KILL_LIMIT,
            players: Array.from(joinedRoom.players.values()).map(sanitizePlayer),
          }),
        );
        return;
      }

      if (!joinedRoom || !playerId) return;

      const resolveActor = (requestedId?: unknown): RoomPlayer | undefined => {
        const rid = typeof requestedId === 'string' ? requestedId : playerId!;
        if (rid !== playerId && rid !== playerId2) return undefined;
        return joinedRoom!.players.get(rid);
      };

      if (type === 'move') {
        const actor = resolveActor(msg.id);
        if (!actor || !actor.alive) return;
        if (typeof msg.x === 'number' && Number.isFinite(msg.x)) actor.x = msg.x;
        if (typeof msg.y === 'number' && Number.isFinite(msg.y)) actor.y = msg.y;
        if (typeof msg.z === 'number' && Number.isFinite(msg.z)) actor.z = msg.z;
        if (typeof msg.yaw === 'number' && Number.isFinite(msg.yaw)) actor.yaw = msg.yaw;
        if (typeof msg.pitch === 'number' && Number.isFinite(msg.pitch)) actor.pitch = msg.pitch;
        if (typeof msg.weapon === 'string') actor.weapon = msg.weapon as WeaponId;
        if (typeof msg.skinId === 'string') actor.skinId = msg.skinId.slice(0, 40);
        if (typeof msg.gunSkinId === 'string') actor.gunSkinId = msg.gunSkinId.slice(0, 40);
      } else if (type === 'shoot') {
        const actor = resolveActor(msg.shooterId);
        if (!actor || !actor.alive) return;
        broadcast(joinedRoom, { type: 'shot', shooterId: actor.id, weapon: actor.weapon });
      } else if (type === 'hit') {
        const actor = resolveActor(msg.attackerId);
        if (!actor || !actor.alive) return;
        const victimId = String(msg.victimId || '');
        const victim = joinedRoom.players.get(victimId);
        const dmg = Number(msg.damage) || 0;
        const weaponName = String(msg.weaponName || 'RIFLE').slice(0, 12);
        if (
          victim &&
          victim.id !== actor.id &&
          victim.team !== actor.team &&
          victim.alive &&
          dmg > 0 &&
          dmg <= 120
        ) {
          applyDamage(joinedRoom, actor, victim, dmg, weaponName);
        }
      }
    });

    ws.on('close', () => {
      if (joinedRoom) {
        if (playerId) joinedRoom.players.delete(playerId);
        if (playerId2) joinedRoom.players.delete(playerId2);
        rebalanceTeams(joinedRoom);
      }
    });
  });

  // Mount Vite middleware in dev, static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Ashen Sector server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error(err);
  process.exit(1);
});
