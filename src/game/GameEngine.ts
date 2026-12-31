import * as THREE from 'three';
import {
  CAMPAIGN_MISSIONS,
  OBJECTIVE_ACTION_LABELS,
  THEME_ATMOSPHERE,
  cellToWorld,
  extractEnemySpawns,
  extractObjectives,
  extractSpawns,
} from './maps';
import {
  HelicopterRig,
  SoldierRig,
  ViewModelRig,
  buildCryingManModel,
  buildHelicopterModel,
  buildLampProp,
  buildObjectiveProp,
  buildPillarOrTree,
  buildSoldierModel,
  buildViewModels,
  createPaddedWallTexture,
} from './models';
import { GUN_SKINS, PLAYER_SKINS } from './progression';
import { DIFFICULTY_SETTINGS, DifficultyLevel } from './i18n';
import { ps1Audio } from './ps1Audio';
import { ThemeTextureSet, applyPs1VertexSnap, createThemeTextures } from './ps1Textures';
import {
  CampaignState,
  CustomMapData,
  DialogueLine,
  GameMode,
  GameSnapshot,
  KillFeedEntry,
  MissionObjectiveType,
  PlayerHudState,
  RENDER_PRESETS,
  RadarBlip,
  RemotePlayerState,
  RenderPreset,
  SecretPromptState,
  SplitOrientation,
  SplitSubMode,
  WEAPON_ORDER,
  WEAPONS,
  WeaponId,
} from './types';

interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  blocksSight: boolean;
}

interface LocalEnemy {
  id: string;
  rig: SoldierRig;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  isHeavy: boolean;
  fireTimer: number;
  moveTimer: number;
  strafeDir: number;
  alerted: boolean;
  speed: number;
}

interface LocalAlly {
  id: 'murdoc' | 'kowalski';
  name: string;
  role: 'tech' | 'assault';
  rig: SoldierRig;
  badge: THREE.Mesh;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  downTimer: number;
  fireTimer: number;
  strafePhase: number;
  offsetAngle: number;
  offsetDist: number;
}

interface ObjectiveEntity {
  id: string;
  x: number;
  z: number;
  type: MissionObjectiveType;
  done: boolean;
  progress: number;
  group: THREE.Group;
  lightMesh: THREE.Mesh;
  pointLight: THREE.PointLight;
}

interface LocalPlayer {
  id: 'p1' | 'p2';
  camera: THREE.PerspectiveCamera;
  viewModel: ViewModelRig;
  worldRig?: SoldierRig; // Visible to the OTHER player in split-screen
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  regenDelay: number;
  alive: boolean;
  respawnIn: number;
  weapon: WeaponId;
  mag: Record<WeaponId, number>;
  reserve: Record<WeaponId, number>;
  fireCooldown: number;
  reloading: boolean;
  reloadTimer: number;
  recoilPitch: number;
  recoilKickZ: number;
  muzzleTimer: number;
  bobTime: number;
  footstepTimer: number;
  hitMarker: number;
  hitHeadshot: boolean;
  damageFlash: number;
  damageAngle: number;
  kills: number;
  deaths: number;
  score: number;
  ads: boolean;
  sprinting: boolean;
  crouching: boolean;
  nearObjective: boolean;
  objectiveProgress: number;
  objectiveActionLabel?: string;
  semiLocked: boolean;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

interface HelicopterEntity {
  id: string;
  rig: HelicopterRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  orbitAngle: number;
  orbitRadius: number;
  orbitSpeed: number;
  baseAlt: number;
  gunCooldown: number;
  burstLeft: number;
  burstTick: number;
  missileCooldown: number;
  missileSide: number;
  crashTimer: number;
}

interface ProjectileEntity {
  mesh: THREE.Mesh;
  kind: 'missile' | 'tracer';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  life: number;
  trailTimer: number;
}

interface ExplosionFx {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface SecretDoorEntity {
  id: string;
  label: string;
  requiresCode: boolean;
  code: string;
  unlocked: boolean;
  openProgress: number;
  doorX: number;
  doorZ: number;
  doorMesh: THREE.Mesh;
  ledMat?: THREE.MeshBasicMaterial;
  roomBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  colliderIdx: number;
  dialogueOnEnter: DialogueLine;
  enteredOnce: boolean;
}

export interface EngineCallbacks {
  onSnapshot: (snap: GameSnapshot) => void;
  onDialogueMouth?: (speaking: boolean, mouthOpen: number) => void;
  onKill?: (headshot: boolean, isMp: boolean) => void;
  onDeath?: (isMp: boolean) => void;
  onSecretFound?: (secretId: string) => void;
  onOpenKeypad?: (secretId: string, label: string) => void;
}

// Reusable scratch math to avoid GC allocations per frame
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _up = new THREE.Vector3(0, 1, 0);

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class GameEngine {
  private container: HTMLElement;
  private cb: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private menuCamera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private snapshotAccum = 0;

  private jitterUniform = { value: 1.0 };
  private renderPreset: RenderPreset = 'ps1';
  private mode: GameMode = 'menu';
  private currentMap!: CustomMapData;
  private textures: ThemeTextureSet | null = null;
  private levelGroup = new THREE.Group();
  private entityGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private colliders: ColliderBox[] = [];
  private wallMeshes: THREE.Object3D[] = [];
  private flickerLights: { light: THREE.PointLight; base: number; seed: number }[] = [];
  private weatherPoints: THREE.Points | null = null;
  private sparks: SparkParticle[] = [];

  private p1!: LocalPlayer;
  private p2: LocalPlayer | null = null;
  private splitOrientation: SplitOrientation = 'horizontal';
  private splitSubMode: SplitSubMode = 'versus';
  private splitWinner: string | null = null;

  private enemies: LocalEnemy[] = [];
  private allies: LocalAlly[] = [];
  private helicopters: HelicopterEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private explosions: ExplosionFx[] = [];
  private rotorSoundTimer = 0;
  private objectives: ObjectiveEntity[] = [];
  private remoteActors = new Map<string, { rig: SoldierRig; targetX: number; targetZ: number; targetYaw: number; alive: boolean; team: 'alpha' | 'bravo' }>();
  private mpPlayers: RemotePlayerState[] = [];
  private mpTeamScores: { alpha: number; bravo: number } = { alpha: 0, bravo: 0 };
  private mpWinner: string | null = null;
  private mpTimeLeft = 600;
  private mpKillLimit = 30;
  private selfMpId: string | null = null;
  private selfMpId2: string | null = null;
  private ws: WebSocket | null = null;
  private mpSendAccum = 0;

  private killFeed: KillFeedEntry[] = [];
  private campaign: CampaignState | undefined;
  private missionIndex = -1;
  private waveDelayTimer = 0;
  private activeDialogue: DialogueLine | null = null;
  private dialogueQueue: DialogueLine[] = [];
  private dialogueEndAt = 0;
  private midDialoguePlayed = false;
  private paused = false;
  private pointerLocked = false;
  private difficulty: DifficultyLevel = 'operative';
  private equippedSkinId = 'delta_olive';
  private equippedGunSkinId = 'standard';
  private secretDoors: SecretDoorEntity[] = [];
  private activeSecretPrompt: SecretPromptState | null = null;
  private foundSecrets = new Set<string>();
  private cryingManRig: { group: THREE.Group; torsoGroup: THREE.Group; headGroup: THREE.Group } | null = null;
  private sobTimer = 1.5;
  private inPaddedRoom = false;
  private prevMpKills = 0;
  private prevMpDeaths = 0;

  private keys = new Set<string>();
  private mouseButtons = new Set<number>();

  private keyDownHandler: (e: KeyboardEvent) => void;
  private keyUpHandler: (e: KeyboardEvent) => void;
  private mouseMoveHandler: (e: MouseEvent) => void;
  private mouseDownHandler: (e: MouseEvent) => void;
  private mouseUpHandler: (e: MouseEvent) => void;
  private wheelHandler: (e: WheelEvent) => void;
  private pointerLockHandler: () => void;
  private resizeHandler: () => void;
  private contextMenuHandler: (e: MouseEvent) => void;

  constructor(container: HTMLElement, initialMap: CustomMapData, cb: EngineCallbacks) {
    this.container = container;
    this.cb = cb;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.28;
    this.renderer.domElement.className = 'w-full h-full block ps1-canvas';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.tabIndex = 0;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.add(this.levelGroup, this.entityGroup, this.fxGroup);

    this.menuCamera = new THREE.PerspectiveCamera(68, 4 / 3, 0.1, 180);

    this.p1 = this.createPlayer('p1');
    this.scene.add(this.p1.camera);

    this.applyRenderResolution();
    this.loadMap(initialMap);

    // Input listeners
    this.keyDownHandler = (e) => this.onKeyDown(e);
    this.keyUpHandler = (e) => this.onKeyUp(e);
    this.mouseMoveHandler = (e) => this.onMouseMove(e);
    this.mouseDownHandler = (e) => this.onMouseDown(e);
    this.mouseUpHandler = (e) => this.onMouseUp(e);
    this.wheelHandler = (e) => this.onWheel(e);
    this.pointerLockHandler = () => {
      this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
      if (
        !this.pointerLocked &&
        (this.mode === 'campaign' || this.mode === 'multiplayer' || this.mode === 'splitscreen')
      ) {
        // Don't auto-freeze split-screen if P2 uses keyboard
        if (this.mode !== 'splitscreen') {
          this.paused = true;
        }
      }
      this.emitSnapshot();
    };
    this.resizeHandler = () => this.applyRenderResolution();
    this.contextMenuHandler = (e) => {
      if (this.mode !== 'menu') e.preventDefault();
    };

    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);
    window.addEventListener('mousemove', this.mouseMoveHandler);
    this.renderer.domElement.addEventListener('mousedown', this.mouseDownHandler);
    window.addEventListener('mouseup', this.mouseUpHandler);
    window.addEventListener('wheel', this.wheelHandler, { passive: true });
    document.addEventListener('pointerlockchange', this.pointerLockHandler);
    window.addEventListener('resize', this.resizeHandler);
    this.renderer.domElement.addEventListener('contextmenu', this.contextMenuHandler);

    this.lastTime = performance.now();
    this.tick();
  }

  private createPlayer(id: 'p1' | 'p2'): LocalPlayer {
    const camera = new THREE.PerspectiveCamera(74, 4 / 3, 0.05, 180);
    const viewModel = buildViewModels(this.jitterUniform);
    viewModel.root.position.set(0.18, -0.17, -0.34);
    camera.add(viewModel.root);

    // Subtle headlamp/flashlight attached to camera so dark bunkers stay readable
    const flash = new THREE.SpotLight(0xd9e0d6, 2.2, 22, Math.PI / 4.2, 0.75, 1.3);
    flash.position.set(0.05, -0.05, 0);
    flash.target.position.set(0, -0.06, -5);
    camera.add(flash);
    camera.add(flash.target);

    return {
      id,
      camera,
      viewModel,
      x: 0,
      y: 0,
      z: 0,
      vy: 0,
      yaw: 0,
      pitch: 0,
      hp: 100,
      maxHp: 100,
      regenDelay: 0,
      alive: true,
      respawnIn: 0,
      weapon: 'm4',
      mag: { m4: 30, shotgun: 6, mp5: 32, pistol: 8 },
      reserve: { m4: 120, shotgun: 30, mp5: 160, pistol: 48 },
      fireCooldown: 0,
      reloading: false,
      reloadTimer: 0,
      recoilPitch: 0,
      recoilKickZ: 0,
      muzzleTimer: 0,
      bobTime: 0,
      footstepTimer: 0,
      hitMarker: 0,
      hitHeadshot: false,
      damageFlash: 0,
      damageAngle: 0,
      kills: 0,
      deaths: 0,
      score: 0,
      ads: false,
      sprinting: false,
      crouching: false,
      nearObjective: false,
      objectiveProgress: 0,
      semiLocked: false,
    };
  }

  private resetPlayerStats(p: LocalPlayer, spawn: { x: number; z: number }) {
    p.x = spawn.x;
    p.y = 0;
    p.z = spawn.z;
    p.vy = 0;
    p.yaw = Math.atan2(-spawn.x, -spawn.z);
    p.pitch = 0;
    p.hp = 100;
    p.alive = true;
    p.respawnIn = 0;
    p.regenDelay = 0;
    p.weapon = 'm4';
    p.mag = { m4: 30, shotgun: 6, mp5: 32, pistol: 8 };
    p.reserve = { m4: 120, shotgun: 30, mp5: 160, pistol: 48 };
    p.reloading = false;
    p.reloadTimer = 0;
    p.fireCooldown = 0;
    p.recoilPitch = 0;
    p.recoilKickZ = 0;
    p.hitMarker = 0;
    p.damageFlash = 0;
    p.kills = 0;
    p.deaths = 0;
    p.score = 0;
    this.syncWeaponVisibility(p);
  }

  private syncWeaponVisibility(p: LocalPlayer) {
    WEAPON_ORDER.forEach((wid) => {
      p.viewModel.weapons[wid].visible = wid === p.weapon;
    });
  }

  public setRenderPreset(preset: RenderPreset): void {
    this.renderPreset = preset;
    this.applyRenderResolution();
  }

  public setSplitOrientation(orient: SplitOrientation): void {
    this.splitOrientation = orient;
  }

  public setDifficulty(d: DifficultyLevel): void {
    this.difficulty = d;
  }

  public setEquippedSkins(skinId: string, gunSkinId: string): void {
    this.equippedSkinId = skinId;
    this.equippedGunSkinId = gunSkinId;
    const g = GUN_SKINS.find((s) => s.id === gunSkinId) ?? GUN_SKINS[0];
    this.p1.viewModel.applyGunSkin(g.bodyHex, g.trimHex, g.stockHex);
    if (this.p2) this.p2.viewModel.applyGunSkin(g.bodyHex, g.trimHex, g.stockHex);
  }

  public setFoundSecrets(ids: string[]): void {
    this.foundSecrets = new Set(ids);
  }

  public unlockSecretDoor(secretId: string): void {
    const door = this.secretDoors.find((d) => d.id === secretId);
    if (!door || door.unlocked) return;
    door.unlocked = true;
    if (door.ledMat) door.ledMat.color.setHex(0x52d675);
    if (door.colliderIdx >= 0 && this.colliders[door.colliderIdx]) {
      this.colliders[door.colliderIdx].minX = 9999;
      this.colliders[door.colliderIdx].maxX = 9999;
    }
    ps1Audio.playSecretFound();
    if (!this.foundSecrets.has(secretId)) {
      this.foundSecrets.add(secretId);
      this.cb.onSecretFound?.(secretId);
    }
    this.paused = false;
    this.requestPointerLock();
    this.emitSnapshot();
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    this.emitSnapshot();
  }

  private applyRenderResolution(): void {
    const def = RENDER_PRESETS.find((r) => r.id === this.renderPreset) ?? RENDER_PRESETS[0];
    this.jitterUniform.value = def.jitter;

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const aspect = w / Math.max(1, h);

    if (def.width === 0) {
      this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
      this.renderer.setSize(w, h, false);
    } else {
      this.renderer.setPixelRatio(1);
      const rw = Math.max(240, def.width);
      const rh = Math.max(180, Math.round(rw / aspect));
      this.renderer.setSize(rw, rh, false);
    }
    this.menuCamera.aspect = aspect;
    this.menuCamera.updateProjectionMatrix();
    this.p1.camera.aspect = aspect;
    this.p1.camera.updateProjectionMatrix();
  }

  public loadMap(map: CustomMapData): void {
    this.currentMap = map;
    this.colliders = [];
    this.wallMeshes = [];
    this.flickerLights = [];
    this.clearEntities();

    // Clear previous level geometry
    while (this.levelGroup.children.length > 0) {
      const child = this.levelGroup.children[0];
      this.levelGroup.remove(child);
    }
    if (this.textures) {
      this.textures.dispose();
      this.textures = null;
    }

    const atmo = THEME_ATMOSPHERE[map.theme];
    this.textures = createThemeTextures(map.theme);
    ps1Audio.setAmbientTheme(map.theme);

    this.scene.background = new THREE.Color(atmo.fogColor);
    const fogD = map.fogDensity || atmo.fogDensity;
    this.scene.fog = new THREE.FogExp2(atmo.fogColor, fogD);

    // Sky dome for outdoor overcast Silent Hill / Trench clouds
    if (!atmo.indoor) {
      const skyGeo = new THREE.SphereGeometry(125, 16, 10);
      const skyMat = new THREE.MeshBasicMaterial({
        map: this.textures.skyDome,
        side: THREE.BackSide,
        fog: false,
      });
      this.levelGroup.add(new THREE.Mesh(skyGeo, skyMat));
    }

    // Lighting rig: bright overcast cloudy Hemisphere + strong diffused daylight key
    const hemi = new THREE.HemisphereLight(
      new THREE.Color(atmo.ambientSky),
      new THREE.Color(atmo.ambientGround),
      atmo.indoor ? 1.15 : 1.45,
    );
    const key = new THREE.DirectionalLight(new THREE.Color(atmo.keyColor), atmo.keyIntensity);
    key.position.set(22, 42, 16);
    this.levelGroup.add(hemi, key);

    const worldSize = map.size * map.cellSize;
    const cs = map.cellSize;

    // Ground plane extending beyond perimeter for outdoor horizon continuity
    const groundSize = atmo.indoor ? worldSize + 4 : worldSize + 90;
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.textures.ground,
      roughness: 0.94,
      metalness: 0.04,
      flatShading: true,
    });
    applyPs1VertexSnap(groundMat, this.jitterUniform);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(groundSize, groundSize, 16, 16), groundMat);
    ground.rotation.x = -Math.PI / 2;
    this.levelGroup.add(ground);

    if (atmo.indoor) {
      const ceilMat = new THREE.MeshStandardMaterial({
        map: this.textures.ceiling,
        roughness: 0.92,
        metalness: 0.1,
        flatShading: true,
      });
      applyPs1VertexSnap(ceilMat, this.jitterUniform);
      const ceil = new THREE.Mesh(
        new THREE.PlaneGeometry(worldSize + 2, worldSize + 2),
        ceilMat,
      );
      ceil.rotation.x = Math.PI / 2;
      ceil.position.y = atmo.ceilingHeight;
      this.levelGroup.add(ceil);
    }

    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.wall,
      roughness: 0.92,
      metalness: 0.08,
      flatShading: true,
    });
    const buildingMat = new THREE.MeshStandardMaterial({
      map: this.textures.building,
      roughness: 0.9,
      metalness: 0.06,
      flatShading: true,
    });
    const coverMat = new THREE.MeshStandardMaterial({
      map: this.textures.cover,
      roughness: 0.94,
      metalness: 0.06,
      flatShading: true,
    });
    const crateMat = new THREE.MeshStandardMaterial({
      map: this.textures.crate,
      roughness: 0.88,
      metalness: 0.12,
      flatShading: true,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: 0x25282a,
      roughness: 0.96,
      metalness: 0.05,
      flatShading: true,
    });
    const wireMat = new THREE.MeshBasicMaterial({
      map: this.textures.wire,
      transparent: true,
      side: THREE.DoubleSide,
      alphaTest: 0.15,
    });
    [wallMat, buildingMat, coverMat, crateMat, roofMat].forEach((m) =>
      applyPs1VertexSnap(m, this.jitterUniform),
    );

    const wallH = atmo.indoor ? atmo.ceilingHeight : map.theme === 'trench' ? 2.5 : 3.6;
    const wallGeo = new THREE.BoxGeometry(cs, wallH, cs);
    const bldgH = 7.4;
    const bldgGeo = new THREE.BoxGeometry(cs, bldgH, cs);
    const roofGeo = new THREE.BoxGeometry(cs + 0.18, 0.35, cs + 0.18);
    const coverGeo = new THREE.BoxGeometry(cs * 0.94, 1.18, cs * 0.56);
    const crateGeo = new THREE.BoxGeometry(cs * 0.58, 1.32, cs * 0.58);
    const wireGeo = new THREE.PlaneGeometry(cs * 0.98, 1.35);

    let lampCount = 0;

    // Pick doorway cell to carve out for this map's hidden secret room
    const secretCell =
      map.theme === 'bunker'
        ? { gx: map.size - 1, gz: 11 } // East wall -> White Padded Room (Code 2877)
        : map.theme === 'trench'
          ? { gx: 10, gz: 0 } // North wall -> Signal Dugout
          : { gx: 0, gz: 10 }; // West wall -> Watchman Cellar

    for (let gz = 0; gz < map.size; gz++) {
      for (let gx = 0; gx < map.size; gx++) {
        const tile = map.grid[gz * map.size + gx];
        if (tile === 'empty' || tile === 'spawn' || tile === 'enemy' || tile === 'objective') continue;
        if (gx === secretCell.gx && gz === secretCell.gz) continue;
        const { x, z } = cellToWorld(gx, gz, map);

        if (tile === 'wall') {
          const mesh = new THREE.Mesh(wallGeo, wallMat);
          mesh.position.set(x, wallH / 2, z);
          this.levelGroup.add(mesh);
          this.wallMeshes.push(mesh);
          this.colliders.push({
            minX: x - cs / 2,
            maxX: x + cs / 2,
            minZ: z - cs / 2,
            maxZ: z + cs / 2,
            height: wallH,
            blocksSight: true,
          });
        } else if (tile === 'building') {
          const mesh = new THREE.Mesh(bldgGeo, buildingMat);
          const hVar = map.theme === 'town' ? ((gx * 7 + gz * 13) % 3) * 1.4 : 0;
          const totalH = bldgH + hVar;
          mesh.scale.y = totalH / bldgH;
          mesh.position.set(x, totalH / 2, z);
          const roof = new THREE.Mesh(roofGeo, roofMat);
          roof.position.set(x, totalH + 0.15, z);
          this.levelGroup.add(mesh, roof);
          this.wallMeshes.push(mesh);
          this.colliders.push({
            minX: x - cs / 2,
            maxX: x + cs / 2,
            minZ: z - cs / 2,
            maxZ: z + cs / 2,
            height: totalH,
            blocksSight: true,
          });
        } else if (tile === 'cover') {
          const mesh = new THREE.Mesh(coverGeo, coverMat);
          const rotY = (gx + gz) % 2 === 0 ? 0 : Math.PI / 2;
          mesh.rotation.y = rotY;
          mesh.position.set(x, 0.59, z);
          this.levelGroup.add(mesh);
          this.wallMeshes.push(mesh);
          const hx = rotY === 0 ? cs * 0.47 : cs * 0.28;
          const hz = rotY === 0 ? cs * 0.28 : cs * 0.47;
          this.colliders.push({
            minX: x - hx,
            maxX: x + hx,
            minZ: z - hz,
            maxZ: z + hz,
            height: 1.18,
            blocksSight: false,
          });
        } else if (tile === 'crate') {
          const mesh = new THREE.Mesh(crateGeo, crateMat);
          mesh.position.set(x, 0.66, z);
          this.levelGroup.add(mesh);
          this.wallMeshes.push(mesh);
          this.colliders.push({
            minX: x - cs * 0.29,
            maxX: x + cs * 0.29,
            minZ: z - cs * 0.29,
            maxZ: z + cs * 0.29,
            height: 1.32,
            blocksSight: false,
          });
        } else if (tile === 'pillar') {
          const pGroup = buildPillarOrTree(map.theme, this.jitterUniform);
          pGroup.position.set(x, 0, z);
          this.levelGroup.add(pGroup);
          this.colliders.push({
            minX: x - 0.52,
            maxX: x + 0.52,
            minZ: z - 0.52,
            maxZ: z + 0.52,
            height: 4.5,
            blocksSight: true,
          });
        } else if (tile === 'wire') {
          const w1 = new THREE.Mesh(wireGeo, wireMat);
          w1.position.set(x, 0.68, z);
          w1.rotation.y = (gx % 2) * 0.4;
          const w2 = new THREE.Mesh(wireGeo, wireMat);
          w2.position.set(x, 0.68, z);
          w2.rotation.y = w1.rotation.y + 0.7;
          this.levelGroup.add(w1, w2);
        } else if (tile === 'light') {
          // Limit active point lights to keep software/PS1 rendering blazingly fast
          if (lampCount < 14) {
            const { group, light } = buildLampProp(map.theme, atmo.lampColor, this.jitterUniform);
            group.position.set(x, 0, z);
            this.levelGroup.add(group);
            this.flickerLights.push({
              light,
              base: light.intensity,
              seed: lampCount * 1.9 + gx * 0.3,
            });
            lampCount++;
          }
        }
      }
    }

    // Floating overcast ash / drizzle / bunker spores
    const count = 420;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * worldSize * 0.95;
      positions[i * 3 + 1] = Math.random() * (atmo.indoor ? 4.8 : 14);
      positions[i * 3 + 2] = (Math.random() - 0.5) * worldSize * 0.95;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const pMat = new THREE.PointsMaterial({
      color: map.theme === 'trench' ? 0xb4b8b0 : map.theme === 'town' ? 0xc8d0d6 : 0x7d9289,
      size: map.theme === 'town' ? 0.11 : 0.15,
      transparent: true,
      opacity: map.theme === 'bunker' ? 0.42 : 0.55,
    });
    this.weatherPoints = new THREE.Points(pGeo, pMat);
    this.levelGroup.add(this.weatherPoints);

    // Build physical hidden secret room connected to the carved doorway
    this.buildSecretRoom(map, secretCell.gx, secretCell.gz);
  }

  private buildSecretRoom(map: CustomMapData, doorGx: number, doorGz: number): void {
    this.secretDoors = [];
    this.cryingManRig = null;
    this.activeSecretPrompt = null;
    const cs = map.cellSize;
    const { x: dx, z: dz } = cellToWorld(doorGx, doorGz, map);
    const doorW = cs;
    const doorH = map.theme === 'bunker' ? 3.2 : 2.8;

    const steelMat = new THREE.MeshStandardMaterial({
      color: map.theme === 'bunker' ? 0x5c6664 : map.theme === 'trench' ? 0x4b4236 : 0x3b3d40,
      roughness: 0.72,
      metalness: 0.35,
      flatShading: true,
    });
    applyPs1VertexSnap(steelMat, this.jitterUniform);

    if (map.theme === 'bunker') {
      // === SECRET ROOM: WHITE PADDED CELL (CODE 2877) WITH CRYING MAN ===
      const paddedTex = createPaddedWallTexture();
      paddedTex.repeat.set(3, 2);
      const padMat = new THREE.MeshStandardMaterial({
        map: paddedTex,
        color: 0xffffff,
        roughness: 0.92,
        metalness: 0.0,
        flatShading: false,
      });
      applyPs1VertexSnap(padMat, this.jitterUniform);

      const roomDepth = 7.4;
      const roomWidth = 6.6;
      const roomH = 4.2;
      const cx = dx + cs * 0.5 + roomDepth * 0.5;
      const cz = dz;

      // White padded floor, ceiling, and 3 enclosed walls
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(roomDepth, roomWidth), padMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(cx, 0.02, cz);
      const ceil = new THREE.Mesh(new THREE.PlaneGeometry(roomDepth, roomWidth), padMat);
      ceil.rotation.x = Math.PI / 2;
      ceil.position.set(cx, roomH, cz);
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, roomH, roomWidth), padMat);
      backWall.position.set(cx + roomDepth / 2, roomH / 2, cz);
      const sideN = new THREE.Mesh(new THREE.BoxGeometry(roomDepth, roomH, 0.4), padMat);
      sideN.position.set(cx, roomH / 2, cz - roomWidth / 2);
      const sideS = new THREE.Mesh(new THREE.BoxGeometry(roomDepth, roomH, 0.4), padMat);
      sideS.position.set(cx, roomH / 2, cz + roomWidth / 2);

      // Harsh white overhead fluorescent light
      const tube = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.12, 0.25),
        new THREE.MeshBasicMaterial({ color: 0xf4f9ff }),
      );
      tube.position.set(cx, roomH - 0.14, cz);
      const cellLight = new THREE.PointLight(0xeef6ff, 5.5, 13, 1.3);
      cellLight.position.set(cx, roomH - 0.5, cz);
      this.flickerLights.push({ light: cellLight, base: 5.5, seed: 7.7 });

      // Sitting crying man tucked in the back corner
      const crying = buildCryingManModel(this.jitterUniform);
      crying.group.position.set(cx + roomDepth * 0.34, 0, cz - roomWidth * 0.31);
      crying.group.rotation.y = -Math.PI * 0.72;
      this.cryingManRig = crying;

      // Locked steel containment door & glowing keypad box on the west face (facing inside bunker)
      const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, doorH, doorW), steelMat);
      doorMesh.position.set(dx + cs * 0.35, doorH / 2, dz);
      // Small observation glass slot
      const slot = new THREE.Mesh(
        new THREE.BoxGeometry(0.31, 0.28, 0.72),
        new THREE.MeshBasicMaterial({ color: 0xdfe9ee }),
      );
      slot.position.set(0, 0.55, 0);
      doorMesh.add(slot);

      const ledMat = new THREE.MeshBasicMaterial({ color: 0xe64539 });
      const keypad = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.36, 0.24),
        new THREE.MeshStandardMaterial({ color: 0x202426 }),
      );
      keypad.position.set(dx - cs * 0.45, 1.35, dz + doorW * 0.45);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.1), ledMat);
      led.position.set(0, 0.1, 0);
      keypad.add(led);

      this.levelGroup.add(floor, ceil, backWall, sideN, sideS, tube, cellLight, crying.group, doorMesh, keypad);

      const colliderIdx = this.colliders.length;
      this.colliders.push({
        minX: dx - cs * 0.4,
        maxX: dx + cs * 0.55,
        minZ: dz - doorW / 2,
        maxZ: dz + doorW / 2,
        height: doorH,
        blocksSight: true,
      });

      this.secretDoors.push({
        id: 'padded_2877',
        label: 'CELL 2877',
        requiresCode: true,
        code: '2877',
        unlocked: this.foundSecrets.has('padded_2877'),
        openProgress: 0,
        doorX: dx,
        doorZ: dz,
        doorMesh,
        ledMat,
        roomBounds: {
          minX: dx - 0.5,
          maxX: cx + roomDepth / 2 - 0.75,
          minZ: cz - roomWidth / 2 + 0.75,
          maxZ: cz + roomWidth / 2 - 0.75,
        },
        colliderIdx,
        enteredOnce: false,
        dialogueOnEnter: {
          id: 'sec-2877',
          speaker: 'enemy',
          speakerName: 'SUBJECT 2877',
          role: 'Containment Cell',
          text: 'Please... turn off the radio. It keeps whispering my name through the fog...',
          durationMs: 4200,
        },
      });
      if (this.foundSecrets.has('padded_2877')) {
        ledMat.color.setHex(0x52d675);
        this.colliders[colliderIdx].minX = 9999;
        this.colliders[colliderIdx].maxX = 9999;
      }
      return;
    }

    if (map.theme === 'trench') {
      const roomMat = new THREE.MeshStandardMaterial({
        map: this.textures!.wall,
        color: 0x8f8878,
        roughness: 0.94,
        flatShading: true,
      });
      const cx = dx;
      const cz = dz - cs * 0.5 - 3.2;
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 6.4), roomMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(cx, 0.02, cz);
      const back = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.0, 0.4), roomMat);
      back.position.set(cx, 1.5, cz - 3.2);
      const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.0, 6.4), roomMat);
      sideW.position.set(cx - 2.8, 1.5, cz);
      const sideE = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.0, 6.4), roomMat);
      sideE.position.set(cx + 2.8, 1.5, cz);
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.9, 0.9),
        new THREE.MeshStandardMaterial({ map: this.textures!.crate }),
      );
      crate.position.set(cx - 1.2, 0.45, cz - 1.8);
      const lamp = new THREE.PointLight(0xf5bd6e, 3.6, 10, 1.5);
      lamp.position.set(cx, 2.3, cz);
      const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.28), steelMat);
      doorMesh.position.set(dx, doorH / 2, dz - cs * 0.3);
      this.levelGroup.add(floor, back, sideW, sideE, crate, lamp, doorMesh);

      const colliderIdx = this.colliders.length;
      this.colliders.push({
        minX: dx - doorW / 2,
        maxX: dx + doorW / 2,
        minZ: dz - cs * 0.5,
        maxZ: dz + cs * 0.4,
        height: doorH,
        blocksSight: true,
      });

      this.secretDoors.push({
        id: 'trench_cache',
        label: 'SIGNAL DUGOUT',
        requiresCode: false,
        code: '',
        unlocked: this.foundSecrets.has('trench_cache'),
        openProgress: 0,
        doorX: dx,
        doorZ: dz,
        doorMesh,
        roomBounds: { minX: cx - 2.2, maxX: cx + 2.2, minZ: cz - 2.6, maxZ: dz + 0.5 },
        colliderIdx,
        enteredOnce: false,
        dialogueOnEnter: {
          id: 'sec-trench',
          speaker: 'kowalski',
          speakerName: 'CPL. KOWALSKI',
          role: 'Recon',
          text: 'Found an ammo stash—and a note scratched on the wall: BUNKER EAST DOOR CODE 2877.',
          durationMs: 4200,
        },
      });
      return;
    }

    // Abandoned Town hidden backroom (west wall)
    const roomMat = new THREE.MeshStandardMaterial({
      map: this.textures!.building,
      color: 0x9aa2a8,
      roughness: 0.92,
      flatShading: true,
    });
    const cx = dx - cs * 0.5 - 3.2;
    const cz = dz;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 5.6), roomMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0.02, cz);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.2, 5.6), roomMat);
    back.position.set(cx - 3.2, 1.6, cz);
    const sideN = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.2, 0.4), roomMat);
    sideN.position.set(cx, 1.6, cz - 2.8);
    const sideS = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.2, 0.4), roomMat);
    sideS.position.set(cx, 1.6, cz + 2.8);
    const lamp = new THREE.PointLight(0xe6b87a, 3.8, 10, 1.5);
    lamp.position.set(cx, 2.4, cz);
    const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, doorH, doorW), steelMat);
    doorMesh.position.set(dx - cs * 0.3, doorH / 2, dz);
    this.levelGroup.add(floor, back, sideN, sideS, lamp, doorMesh);

    const colliderIdx = this.colliders.length;
    this.colliders.push({
      minX: dx - cs * 0.5,
      maxX: dx + cs * 0.4,
      minZ: dz - doorW / 2,
      maxZ: dz + doorW / 2,
      height: doorH,
      blocksSight: true,
    });

    this.secretDoors.push({
      id: 'town_cellar',
      label: 'WATCHMAN ROOM',
      requiresCode: false,
      code: '',
      unlocked: this.foundSecrets.has('town_cellar'),
      openProgress: 0,
      doorX: dx,
      doorZ: dz,
      doorMesh,
      roomBounds: { minX: cx - 2.6, maxX: dx + 0.5, minZ: cz - 2.2, maxZ: cz + 2.2 },
      colliderIdx,
      enteredOnce: false,
      dialogueOnEnter: {
        id: 'sec-town',
        speaker: 'sable',
        speakerName: 'SABLE',
        role: 'Command Radio',
        text: 'Tape log recovered: "They locked him in the white cell under the bunker. Code 2877."',
        durationMs: 4200,
      },
    });
  }

  private clearEntities(): void {
    while (this.entityGroup.children.length > 0) {
      this.entityGroup.remove(this.entityGroup.children[0]);
    }
    while (this.fxGroup.children.length > 0) {
      this.fxGroup.remove(this.fxGroup.children[0]);
    }
    this.enemies = [];
    this.allies = [];
    this.helicopters = [];
    this.projectiles = [];
    this.explosions = [];
    this.objectives = [];
    this.sparks = [];
    this.remoteActors.clear();
    if (this.p2?.worldRig) {
      this.p2.worldRig = undefined;
    }
    if (this.p1.worldRig) {
      this.p1.worldRig = undefined;
    }
  }

  public startCampaignMission(missionIdx: number, customMap?: CustomMapData, startWave = 1): void {
    ps1Audio.unlock();
    ps1Audio.stopDialogue();
    this.dialogueQueue = [];
    this.activeDialogue = null;
    this.disconnectMultiplayer();
    this.mode = 'campaign';
    this.paused = false;
    this.p2 = null;
    this.killFeed = [];
    this.midDialoguePlayed = false;
    this.waveDelayTimer = 0;
    this.rotorSoundTimer = 0;

    const mission = missionIdx >= 0 ? CAMPAIGN_MISSIONS[missionIdx] : null;
    const objType: MissionObjectiveType = mission?.objectiveType ?? 'secure';
    const actionLabel = mission?.actionLabel ?? OBJECTIVE_ACTION_LABELS[objType];
    const mapToLoad = customMap ?? this.currentMap;
    this.missionIndex = missionIdx;
    this.loadMap(mapToLoad);

    const spawns = extractSpawns(mapToLoad);
    this.resetPlayerStats(this.p1, spawns[0]);

    // Build objectives tailored to mission objective type
    const objCoords = extractObjectives(mapToLoad);
    objCoords.forEach((coord, i) => {
      const prop = buildObjectiveProp(mapToLoad.theme, this.jitterUniform, objType);
      prop.group.position.set(coord.x, 0, coord.z);
      this.entityGroup.add(prop.group);
      this.objectives.push({
        id: `obj-${i}`,
        x: coord.x,
        z: coord.z,
        type: objType,
        done: false,
        progress: 0,
        ...prop,
      });
    });

    const totalWaves = mission ? mission.waves : 2;
    const clampedWave = Math.min(totalWaves, Math.max(1, Math.floor(startWave)));
    this.campaign = {
      missionIndex: missionIdx,
      missionTitle: mission ? mission.title : mapToLoad.name,
      objectiveLabel: mission ? mission.objectiveLabel : 'Clear sector & secure objectives',
      objectiveType: objType,
      objectiveActionLabel: actionLabel,
      objectivesDone: 0,
      objectivesTotal: this.objectives.length,
      enemiesRemaining: 0,
      wave: clampedWave,
      totalWaves,
      complete: false,
      failed: false,
    };

    this.p1.objectiveActionLabel = actionLabel;

    // Spawn allied AI squadmates (Murdoc & Kowalski) fighting alongside the player
    this.spawnAllies(spawns[0]);

    this.spawnEnemyWave(
      mission ? mission.enemiesPerWave : 5,
      mission ? mission.hasHeavy && clampedWave === totalWaves : false,
    );

    // Spawn attack gunship helicopter(s) on outdoor campaign missions
    if (!THEME_ATMOSPHERE[mapToLoad.theme].indoor) {
      const heliCount = missionIdx >= 14 ? 2 : 1;
      this.spawnHelicopters(heliCount);
    }

    if (mission) {
      this.queueDialogue(mission.introDialogue);
    } else {
      this.queueDialogue([
        {
          id: 'cust-1',
          speaker: 'sable',
          speakerName: 'SABLE',
          role: 'Command Radio',
          text: `Deployed to custom sector ${mapToLoad.name}. Clear hostiles and hold the beacon.`,
          durationMs: 3400,
        },
        {
          id: 'cust-2',
          speaker: 'murdoc',
          speakerName: 'MURDOC',
          role: 'Cyber & Tech Ops',
          text: 'Systems online. Me and Kowalski have your flank, Sergeant.',
          durationMs: 3000,
        },
      ]);
    }

    this.requestPointerLock();
    this.emitSnapshot();
  }

  public startSplitScreen(map: CustomMapData, subMode: SplitSubMode, orientation: SplitOrientation): void {
    ps1Audio.unlock();
    this.disconnectMultiplayer();
    this.mode = 'splitscreen';
    this.splitSubMode = subMode;
    this.splitOrientation = orientation;
    this.splitWinner = null;
    this.paused = false;
    this.killFeed = [];
    this.campaign = undefined;

    this.loadMap(map);
    const spawns = extractSpawns(map);
    const sp1 = spawns[0];
    const sp2 = spawns[Math.min(1, spawns.length - 1)];

    this.resetPlayerStats(this.p1, sp1);
    this.p2 = this.createPlayer('p2');
    this.scene.add(this.p2.camera);
    this.resetPlayerStats(this.p2, sp2.x === sp1.x && sp2.z === sp1.z ? { x: sp1.x + 6, z: sp1.z + 6 } : sp2);

    // Give each split-screen player a visible body rig for the other player's camera
    this.p1.worldRig = buildSoldierModel(0x52614a, 0x2b2e28, 0xa3d49a, this.jitterUniform);
    this.p2.worldRig = buildSoldierModel(0x4b5864, 0x292b2e, 0xe6a85c, this.jitterUniform);
    this.entityGroup.add(this.p1.worldRig.group, this.p2.worldRig.group);

    if (subMode === 'coop') {
      this.campaign = {
        missionIndex: -1,
        missionTitle: `${map.name} Co-op`,
        objectiveLabel: 'Survive incoming waves together',
        objectivesDone: 0,
        objectivesTotal: 0,
        enemiesRemaining: 0,
        wave: 1,
        totalWaves: 3,
        complete: false,
        failed: false,
      };
      this.spawnEnemyWave(6, false);
    } else {
      // Versus + 2 roaming bots for frantic split-screen action
      this.spawnEnemyWave(2, false);
    }

    this.queueDialogue([
      {
        id: 'sp-1',
        speaker: 'sable',
        speakerName: 'SABLE',
        role: 'Command Radio',
        text:
          subMode === 'versus'
            ? 'Split-screen arena hot. First to ten kills takes the sector.'
            : 'Co-op defense active. Hold your ground until extraction.',
        durationMs: 3100,
      },
    ]);

    this.emitSnapshot();
  }

  public joinMultiplayerSession(
    ws: WebSocket,
    selfId: string,
    mapData: CustomMapData,
    spawn: { x: number; z: number },
    initialPlayers: RemotePlayerState[],
    splitOptions?: {
      selfId2: string;
      spawn2: { x: number; z: number };
      orientation: SplitOrientation;
    },
  ): void {
    ps1Audio.unlock();
    this.disconnectMultiplayer();
    this.ws = ws;
    this.selfMpId = selfId;
    this.selfMpId2 = splitOptions?.selfId2 ?? null;
    this.mode = 'multiplayer';
    this.paused = false;
    this.campaign = undefined;
    this.mpWinner = null;
    this.mpTeamScores = { alpha: 0, bravo: 0 };
    this.killFeed = [];
    this.prevMpKills = 0;
    this.prevMpDeaths = 0;
    this.mpPlayers = initialPlayers;

    this.loadMap(mapData);
    this.resetPlayerStats(this.p1, spawn);

    if (splitOptions) {
      this.splitOrientation = splitOptions.orientation;
      this.p2 = this.createPlayer('p2');
      this.scene.add(this.p2.camera);
      this.resetPlayerStats(this.p2, splitOptions.spawn2);
      this.p1.worldRig = buildSoldierModel(0x52614a, 0x2b2e28, 0xa3d49a, this.jitterUniform);
      this.p2.worldRig = buildSoldierModel(0x4b5864, 0x292b2e, 0xe6a85c, this.jitterUniform);
      this.entityGroup.add(this.p1.worldRig.group, this.p2.worldRig.group);
    } else {
      this.p2 = null;
    }

    const syncLocalMp = (lp: LocalPlayer, mpId: string | null) => {
      if (!mpId) return;
      const entry = this.mpPlayers.find((pl) => pl.id === mpId);
      if (entry) {
        lp.kills = entry.kills;
        lp.deaths = entry.deaths;
        if (!entry.alive && lp.alive) {
          lp.alive = false;
          lp.hp = 0;
          lp.respawnIn = 3;
        }
      }
    };

    ws.onmessage = (ev) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      const type = String(msg.type || '');
      if (type === 'state') {
        this.mpPlayers = (msg.players as RemotePlayerState[]) ?? [];
        if (msg.teamScores && typeof msg.teamScores === 'object') {
          const ts = msg.teamScores as { alpha?: number; bravo?: number };
          this.mpTeamScores = { alpha: Number(ts.alpha) || 0, bravo: Number(ts.bravo) || 0 };
        }
        this.killFeed = (msg.killFeed as KillFeedEntry[]) ?? [];
        this.mpTimeLeft = Number(msg.timeLeft) || 0;
        this.mpWinner = (msg.winner as string | null) ?? null;
        this.mpKillLimit = Number(msg.killLimit) || 30;
        this.syncRemoteActors();
        const prevK = this.prevMpKills;
        const prevD = this.prevMpDeaths;
        syncLocalMp(this.p1, this.selfMpId);
        if (this.p1.kills > prevK) {
          for (let i = 0; i < this.p1.kills - prevK; i++) this.cb.onKill?.(false, true);
        }
        if (this.p1.deaths > prevD) {
          for (let i = 0; i < this.p1.deaths - prevD; i++) this.cb.onDeath?.(true);
        }
        this.prevMpKills = this.p1.kills;
        this.prevMpDeaths = this.p1.deaths;
        if (this.p2) syncLocalMp(this.p2, this.selfMpId2);
      } else if (type === 'respawn') {
        const target =
          msg.targetId && msg.targetId === this.selfMpId2 && this.p2 ? this.p2 : this.p1;
        target.alive = true;
        target.hp = 100;
        target.x = Number(msg.x) || 0;
        target.z = Number(msg.z) || 0;
        target.mag[target.weapon] = WEAPONS[target.weapon].magSize;
      } else if (type === 'damaged') {
        const target =
          msg.targetId && msg.targetId === this.selfMpId2 && this.p2 ? this.p2 : this.p1;
        const dmg = Number(msg.damage) || 0;
        target.hp = Math.max(0, target.hp - dmg);
        target.damageFlash = 1;
        target.regenDelay = 3.5;
        if (typeof msg.fromX === 'number' && typeof msg.fromZ === 'number') {
          target.damageAngle =
            Math.atan2(msg.fromX - target.x, msg.fromZ - target.z) - target.yaw;
        }
        ps1Audio.playDamage();
      } else if (type === 'shot') {
        const sid = String(msg.shooterId || '');
        if (sid !== this.selfMpId && sid !== this.selfMpId2) {
          ps1Audio.playGunshot((msg.weapon as WeaponId) || 'm4', true);
          const actor = this.remoteActors.get(sid);
          if (actor) actor.rig.flashTimer = 0.08;
        }
      }
    };

    this.queueDialogue([
      {
        id: 'mp-1',
        speaker: 'sable',
        speakerName: 'SABLE',
        role: 'Command Radio',
        text: splitOptions
          ? `Online split-screen live in ${mapData.name}. Teams balanced automatically (Alpha vs Bravo).`
          : `Linked to ${mapData.name}. Team Deathmatch — Alpha vs Bravo. First team to thirty eliminations.`,
        durationMs: 3200,
      },
    ]);

    if (!splitOptions) {
      this.requestPointerLock();
    }
    this.emitSnapshot();
  }

  public disconnectMultiplayer(): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.selfMpId = null;
    this.selfMpId2 = null;
    this.mpPlayers = [];
    this.mpTeamScores = { alpha: 0, bravo: 0 };
  }

  public returnToMenu(previewMap?: CustomMapData): void {
    this.disconnectMultiplayer();
    ps1Audio.stopDialogue();
    this.dialogueQueue = [];
    this.activeDialogue = null;
    this.mode = 'menu';
    this.paused = false;
    this.p2 = null;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    if (previewMap) {
      this.loadMap(previewMap);
    } else {
      this.clearEntities();
    }
    this.emitSnapshot();
  }

  public resumeGame(): void {
    this.paused = false;
    if (this.mode !== 'splitscreen') {
      this.requestPointerLock();
    }
    this.emitSnapshot();
  }

  public requestPointerLock(): void {
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // headless / sandbox may decline pointer lock; fallback keyboard turning works
    }
  }

  private queueDialogue(lines: DialogueLine[]): void {
    this.dialogueQueue.push(...lines);
  }

  private spawnEnemyWave(count: number, includeHeavy: boolean): void {
    const spawns = extractEnemySpawns(this.currentMap);
    const diff = DIFFICULTY_SETTINGS[this.difficulty];
    for (let i = 0; i < count; i++) {
      const sp = spawns[i % spawns.length];
      const isHeavy = includeHeavy && i === count - 1;
      const rig = buildSoldierModel(
        isHeavy ? 0x3b3630 : 0x564c40,
        isHeavy ? 0x262624 : 0x33302b,
        0x5a5046,
        this.jitterUniform,
        isHeavy,
        isHeavy ? 'helmet' : i % 3 === 0 ? 'beanie' : i % 3 === 1 ? 'cap' : 'helmet',
      );
      const ex = sp.x + (Math.random() - 0.5) * 2.2;
      const ez = sp.z + (Math.random() - 0.5) * 2.2;
      rig.group.position.set(ex, 0, ez);
      this.entityGroup.add(rig.group);
      const scaledHp = Math.round((isHeavy ? 220 : 85) * diff.enemyHpMult);
      this.enemies.push({
        id: `e-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        rig,
        x: ex,
        z: ez,
        yaw: Math.random() * Math.PI * 2,
        hp: scaledHp,
        maxHp: scaledHp,
        alive: true,
        isHeavy,
        fireTimer: (0.9 + Math.random() * 1.4) * diff.fireRateMult,
        moveTimer: 1 + Math.random() * 2,
        strafeDir: Math.random() > 0.5 ? 1 : -1,
        alerted: false,
        speed: isHeavy ? 2.2 : 3.0 + Math.random() * 0.6,
      });
    }
  }

  private spawnAllies(playerSpawn: { x: number; z: number }): void {
    const configs: Array<{
      id: 'murdoc' | 'kowalski';
      name: string;
      role: 'tech' | 'assault';
      uniform: number;
      gear: number;
      accent: number;
      headgear: 'cap' | 'helmet';
      offsetAngle: number;
      offsetDist: number;
    }> = [
      {
        id: 'murdoc',
        name: 'MURDOC',
        role: 'tech',
        uniform: 0x3f4e54, // slate-olive tech specialist
        gear: 0x242a2e,
        accent: 0x58d4e8, // cyan tech badge
        headgear: 'cap',
        offsetAngle: -Math.PI * 0.65,
        offsetDist: 2.8,
      },
      {
        id: 'kowalski',
        name: 'KOWALSKI',
        role: 'assault',
        uniform: 0x625c44, // olive-tan heavy point
        gear: 0x2d2e27,
        accent: 0x8fd67c, // green friendly badge
        headgear: 'helmet',
        offsetAngle: Math.PI * 0.65,
        offsetDist: 3.1,
      },
    ];

    configs.forEach((cfg) => {
      const rig = buildSoldierModel(
        cfg.uniform,
        cfg.gear,
        cfg.accent,
        this.jitterUniform,
        false,
        cfg.headgear,
      );
      const badge = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16, 0),
        new THREE.MeshBasicMaterial({ color: cfg.accent }),
      );
      badge.position.set(0, 2.25, 0);
      rig.group.add(badge);

      // Find unobstructed spawn spot beside player
      let sx = playerSpawn.x;
      let sz = playerSpawn.z;
      for (const dist of [cfg.offsetDist, 1.8, 4.0, 0.8]) {
        const cx = playerSpawn.x + Math.sin(cfg.offsetAngle) * dist;
        const cz = playerSpawn.z + Math.cos(cfg.offsetAngle) * dist;
        if (!this.isPositionBlocked(cx, cz, 0.48)) {
          sx = cx;
          sz = cz;
          break;
        }
      }

      rig.group.position.set(sx, 0, sz);
      this.entityGroup.add(rig.group);
      this.allies.push({
        id: cfg.id,
        name: cfg.name,
        role: cfg.role,
        rig,
        badge,
        x: sx,
        z: sz,
        yaw: this.p1.yaw + Math.PI,
        hp: 120,
        maxHp: 120,
        downTimer: 0,
        fireTimer: 0.5 + Math.random() * 0.5,
        strafePhase: Math.random() * Math.PI * 2,
        offsetAngle: cfg.offsetAngle,
        offsetDist: cfg.offsetDist,
      });
    });
  }

  private completeObjective(obj: ObjectiveEntity): void {
    obj.done = true;
    const mat = obj.lightMesh.material as THREE.MeshBasicMaterial;
    const cap = obj.group.getObjectByName('beaconCap') as THREE.Mesh | undefined;

    if (obj.type === 'clear_base' || obj.type === 'demolition') {
      this.spawnExplosion(obj.x, 1.25, obj.z, 2.8);
      ps1Audio.playExplosion();
      mat.color.setHex(0x3a3634);
      obj.pointLight.intensity = 0.25;
      obj.pointLight.color.setHex(0xff6b2e);
      if (cap) cap.visible = false;
    } else if (obj.type === 'sabotage') {
      this.spawnExplosion(obj.x, 1.1, obj.z, 1.7);
      ps1Audio.playKeypadBeep('err');
      mat.color.setHex(0x383c3e);
      obj.pointLight.intensity = 0.2;
      if (cap) cap.visible = false;
    } else if (obj.type === 'hack') {
      ps1Audio.playKeypadBeep('ok');
      mat.color.setHex(0x52e8b0);
      obj.pointLight.color.setHex(0x52e8b0);
    } else {
      ps1Audio.playObjectiveChime();
      mat.color.setHex(0x63b875);
      obj.pointLight.color.setHex(0x63b875);
    }

    if (this.campaign) {
      this.campaign.objectivesDone = this.objectives.filter((o) => o.done).length;
      if (!this.midDialoguePlayed && this.missionIndex >= 0) {
        this.midDialoguePlayed = true;
        this.queueDialogue(CAMPAIGN_MISSIONS[this.missionIndex].midDialogue);
      }
    }
  }

  private spawnHelicopters(count: number): void {
    const diff = DIFFICULTY_SETTINGS[this.difficulty];
    for (let i = 0; i < count; i++) {
      const rig = buildHelicopterModel(this.jitterUniform);
      const orbitAngle = (i * Math.PI * 2) / Math.max(1, count) + 0.6;
      const orbitRadius = 17 + i * 5;
      const baseAlt = 9.5 + i * 2.2;
      const x = Math.cos(orbitAngle) * orbitRadius;
      const z = Math.sin(orbitAngle) * orbitRadius;
      rig.group.position.set(x, baseAlt, z);
      this.entityGroup.add(rig.group);
      const maxHp = Math.round(220 * diff.enemyHpMult);
      this.helicopters.push({
        id: `heli-${Date.now()}-${i}`,
        rig,
        x,
        y: baseAlt,
        z,
        yaw: orbitAngle + Math.PI / 2,
        hp: maxHp,
        maxHp,
        alive: true,
        orbitAngle,
        orbitRadius,
        orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.34 + i * 0.05),
        baseAlt,
        gunCooldown: 2.8 + i * 1.2,
        burstLeft: 0,
        burstTick: 0,
        missileCooldown: 5.2 + i * 1.8,
        missileSide: 1,
        crashTimer: 0,
      });
    }
  }

  private syncRemoteActors(): void {
    const seen = new Set<string>();
    this.mpPlayers.forEach((rp) => {
      if (rp.id === this.selfMpId || rp.id === this.selfMpId2) return;
      seen.add(rp.id);
      let actor = this.remoteActors.get(rp.id);
      if (!actor) {
        const skin = PLAYER_SKINS.find((s) => s.id === rp.skinId);
        const col = skin ? skin.uniformHex : new THREE.Color(rp.color || '#6d7a64').getHex();
        const gear = skin ? skin.gearHex : 0x2a2d29;
        const rig = buildSoldierModel(col, gear, 0x706658, this.jitterUniform, false, skin?.headgear);
        rig.group.position.set(rp.x, 0, rp.z);
        this.entityGroup.add(rig.group);
        actor = { rig, targetX: rp.x, targetZ: rp.z, targetYaw: rp.yaw, alive: rp.alive, team: rp.team };
        this.remoteActors.set(rp.id, actor);
      }
      actor.targetX = rp.x;
      actor.targetZ = rp.z;
      actor.targetYaw = rp.yaw;
      actor.alive = rp.alive;
      actor.team = rp.team;
      actor.rig.group.visible = rp.alive;
    });

    this.remoteActors.forEach((actor, id) => {
      if (!seen.has(id)) {
        this.entityGroup.remove(actor.rig.group);
        this.remoteActors.delete(id);
      }
    });
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (this.mode === 'menu') return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);

    if (e.code === 'Escape') {
      if (this.mode === 'splitscreen') {
        this.paused = !this.paused;
        this.emitSnapshot();
      }
      return;
    }

    if (this.paused) return;

    if (e.code === 'KeyR') this.startReload(this.p1);
    if (e.code === 'KeyF') this.interactSecretDoor();
    if (e.code === 'Digit1') this.switchWeapon(this.p1, 'm4');
    if (e.code === 'Digit2') this.switchWeapon(this.p1, 'shotgun');
    if (e.code === 'Digit3') this.switchWeapon(this.p1, 'mp5');
    if (e.code === 'Digit4') this.switchWeapon(this.p1, 'pistol');

    // Player 2 reload & weapon cycle in split-screen
    if (this.p2) {
      if (e.code === 'KeyU') this.startReload(this.p2);
      if (e.code === 'KeyO') {
        const idx = (WEAPON_ORDER.indexOf(this.p2.weapon) + 1) % WEAPON_ORDER.length;
        this.switchWeapon(this.p2, WEAPON_ORDER[idx]);
      }
    }
  }

  private interactSecretDoor(): void {
    for (const door of this.secretDoors) {
      const dist = Math.hypot(this.p1.x - door.doorX, this.p1.z - door.doorZ);
      if (dist < 4.5 && !door.unlocked) {
        if (door.requiresCode) {
          this.paused = true;
          if (document.pointerLockElement === this.renderer.domElement) {
            document.exitPointerLock();
          }
          this.cb.onOpenKeypad?.(door.id, door.label);
          this.emitSnapshot();
        } else {
          this.unlockSecretDoor(door.id);
        }
        return;
      }
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
    if (e.code === 'KeyG') this.p1.semiLocked = false;
    if (this.p2 && (e.code === 'Enter' || e.code === 'Slash' || e.code === 'Numpad0')) {
      this.p2.semiLocked = false;
    }
  }

  private onMouseMove(e: MouseEvent): void {
    if (this.mode === 'menu' || this.paused) return;
    if (this.pointerLocked || this.mouseButtons.has(0) || this.mode === 'splitscreen') {
      const sens = this.p1.ads ? 0.0014 : 0.0023;
      this.p1.yaw -= e.movementX * sens;
      this.p1.pitch = THREE.MathUtils.clamp(this.p1.pitch - e.movementY * sens, -1.35, 1.35);
    }
  }

  private onMouseDown(e: MouseEvent): void {
    ps1Audio.unlock();
    this.mouseButtons.add(e.button);
    if (this.mode !== 'menu' && !this.paused && !this.pointerLocked) {
      this.requestPointerLock();
    }
  }

  private onMouseUp(e: MouseEvent): void {
    this.mouseButtons.delete(e.button);
    if (e.button === 0) this.p1.semiLocked = false;
  }

  private onWheel(e: WheelEvent): void {
    if (this.mode === 'menu' || this.paused) return;
    const dir = e.deltaY > 0 ? 1 : -1;
    const idx = (WEAPON_ORDER.indexOf(this.p1.weapon) + dir + WEAPON_ORDER.length) % WEAPON_ORDER.length;
    this.switchWeapon(this.p1, WEAPON_ORDER[idx]);
  }

  private switchWeapon(p: LocalPlayer, next: WeaponId): void {
    if (p.weapon === next) return;
    p.weapon = next;
    p.reloading = false;
    p.reloadTimer = 0;
    p.fireCooldown = 0.25;
    this.syncWeaponVisibility(p);
    ps1Audio.playReload('start');
  }

  private startReload(p: LocalPlayer): void {
    if (p.reloading || !p.alive) return;
    const def = WEAPONS[p.weapon];
    if (p.mag[p.weapon] >= def.magSize || p.reserve[p.weapon] <= 0) return;
    p.reloading = true;
    p.reloadTimer = def.reloadTime;
    ps1Audio.playReload('start');
  }

  private isPositionBlocked(x: number, z: number, radius = 0.42): boolean {
    const insideUnlockedSecret = this.secretDoors.some(
      (d) =>
        d.unlocked &&
        x >= d.roomBounds.minX &&
        x <= d.roomBounds.maxX &&
        z >= d.roomBounds.minZ &&
        z <= d.roomBounds.maxZ,
    );
    const half = (this.currentMap.size * this.currentMap.cellSize) / 2 - 0.5;
    if (!insideUnlockedSecret && (Math.abs(x) > half || Math.abs(z) > half)) return true;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
        return true;
      }
    }
    return false;
  }

  private updateDialogue(dt: number): void {
    const now = performance.now();
    if (this.activeDialogue && now >= this.dialogueEndAt) {
      this.activeDialogue = null;
      this.cb.onDialogueMouth?.(false, 0);
    }
    if (!this.activeDialogue && this.dialogueQueue.length > 0 && dt >= 0) {
      const next = this.dialogueQueue.shift()!;
      this.activeDialogue = next;
      this.dialogueEndAt = now + next.durationMs;
      ps1Audio.speakDialogue(next.speaker, next.text, this.cb.onDialogueMouth);
    }
  }

  private updatePlayer(p: LocalPlayer, dt: number): void {
    if (!p.alive) {
      p.respawnIn -= dt;
      if (this.mode === 'splitscreen' && p.respawnIn <= 0 && !this.splitWinner) {
        const spawns = extractSpawns(this.currentMap);
        const sp = spawns[Math.floor(Math.random() * spawns.length)];
        p.x = sp.x;
        p.z = sp.z;
        p.hp = 100;
        p.alive = true;
        p.mag[p.weapon] = WEAPONS[p.weapon].magSize;
      }
      if (this.mode === 'campaign' && p.respawnIn <= 0 && this.campaign) {
        this.campaign.failed = true;
      }
      return;
    }

    // Regenerating Call-of-Duty health after cover delay (more forgiving survivability)
    if (p.regenDelay > 0) {
      p.regenDelay -= dt;
    } else if (p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + 24 * dt);
    }

    p.hitMarker = Math.max(0, p.hitMarker - dt * 3.8);
    p.damageFlash = Math.max(0, p.damageFlash - dt * 2.2);
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    p.muzzleTimer = Math.max(0, p.muzzleTimer - dt);

    // Input mapping
    let moveF = 0;
    let moveR = 0;
    let wantJump = false;
    let wantSprint = false;
    let wantCrouch = false;
    let wantFire = false;
    let wantAds = false;

    if (p.id === 'p1') {
      if (this.keys.has('KeyW')) moveF += 1;
      if (this.keys.has('KeyS')) moveF -= 1;
      if (this.keys.has('KeyD')) moveR += 1;
      if (this.keys.has('KeyA')) moveR -= 1;
      if (this.keys.has('KeyQ')) p.yaw += 2.2 * dt;
      if (this.keys.has('KeyE') && !p.nearObjective) p.yaw -= 2.2 * dt;
      wantJump = this.keys.has('Space');
      wantSprint = this.keys.has('ShiftLeft') && moveF > 0;
      wantCrouch = this.keys.has('KeyC');
      wantFire = this.mouseButtons.has(0) || this.keys.has('KeyG');
      wantAds = this.mouseButtons.has(2);
    } else {
      // Classic split-screen keyboard controls for Player 2
      if (this.keys.has('ArrowUp')) moveF += 1;
      if (this.keys.has('ArrowDown')) moveF -= 1;
      if (this.keys.has('KeyL')) p.yaw -= 2.4 * dt;
      if (this.keys.has('KeyJ')) p.yaw += 2.4 * dt;
      if (this.keys.has('KeyI')) p.pitch = THREE.MathUtils.clamp(p.pitch + 1.8 * dt, -1.2, 1.2);
      if (this.keys.has('KeyK')) p.pitch = THREE.MathUtils.clamp(p.pitch - 1.8 * dt, -1.2, 1.2);
      if (this.keys.has('ArrowRight')) moveR += 1;
      if (this.keys.has('ArrowLeft')) moveR -= 1;
      wantJump = this.keys.has('ShiftRight');
      wantFire = this.keys.has('Enter') || this.keys.has('Slash') || this.keys.has('Numpad0');
    }

    p.sprinting = wantSprint && !wantAds;
    p.crouching = wantCrouch;
    p.ads = wantAds;

    const speed = p.crouching ? 3.1 : p.sprinting ? 7.8 : p.ads ? 3.6 : 5.5;
    _fwd.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    _right.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw));

    const moving = moveF !== 0 || moveR !== 0;
    if (moving) {
      const len = Math.hypot(moveF, moveR) || 1;
      const dx = (_fwd.x * (moveF / len) + _right.x * (moveR / len)) * speed * dt;
      const dz = (_fwd.z * (moveF / len) + _right.z * (moveR / len)) * speed * dt;
      if (!this.isPositionBlocked(p.x + dx, p.z)) p.x += dx;
      if (!this.isPositionBlocked(p.x, p.z + dz)) p.z += dz;

      p.bobTime += dt * (p.sprinting ? 14 : 9);
      p.footstepTimer -= dt;
      if (p.footstepTimer <= 0 && p.y <= 0.01) {
        ps1Audio.playFootstep();
        p.footstepTimer = p.sprinting ? 0.28 : 0.42;
      }
    }

    // Jump & gravity
    if (wantJump && p.y <= 0.01) {
      p.vy = 5.4;
    }
    p.vy -= 16 * dt;
    p.y += p.vy * dt;
    if (p.y < 0) {
      p.y = 0;
      p.vy = 0;
    }

    // Reloading
    if (p.reloading) {
      p.reloadTimer -= dt;
      if (p.reloadTimer <= 0) {
        const def = WEAPONS[p.weapon];
        const need = def.magSize - p.mag[p.weapon];
        const take = Math.min(need, p.reserve[p.weapon]);
        p.mag[p.weapon] += take;
        p.reserve[p.weapon] -= take;
        p.reloading = false;
        ps1Audio.playReload('end');
      }
    }

    // Firing
    if (wantFire && !p.reloading && p.fireCooldown <= 0) {
      const def = WEAPONS[p.weapon];
      if (!def.automatic && p.semiLocked) {
        // Wait for trigger release
      } else if (p.mag[p.weapon] > 0) {
        this.fireWeapon(p);
        if (!def.automatic) p.semiLocked = true;
      } else {
        this.startReload(p);
      }
    }

    // Smooth camera & weapon kinematics
    p.recoilPitch = THREE.MathUtils.damp(p.recoilPitch, 0, 14, dt);
    p.recoilKickZ = THREE.MathUtils.damp(p.recoilKickZ, 0, 16, dt);

    const eyeH = p.crouching ? 1.12 : 1.66;
    const bobY = moving ? Math.sin(p.bobTime * 2) * 0.032 : 0;
    p.camera.position.set(p.x, eyeH + p.y + bobY, p.z);
    p.camera.rotation.order = 'YXZ';
    p.camera.rotation.y = p.yaw;
    p.camera.rotation.x = THREE.MathUtils.clamp(p.pitch + p.recoilPitch, -1.45, 1.45);
    p.camera.rotation.z = 0;

    const targetFov = p.ads ? WEAPONS[p.weapon].adsFov : p.sprinting ? 81 : 74;
    if (Math.abs(p.camera.fov - targetFov) > 0.1) {
      p.camera.fov = THREE.MathUtils.damp(p.camera.fov, targetFov, 14, dt);
      p.camera.updateProjectionMatrix();
    }

    // Keep viewmodel visible with holo/red-dot sight raised cleanly to eye center when ADS
    const vmTargetX = p.ads ? 0 : 0.18 + (moving ? Math.cos(p.bobTime) * 0.012 : 0);
    const vmTargetY = p.ads
      ? p.weapon === 'm4'
        ? -0.101
        : -0.095
      : p.reloading
      ? -0.34
      : -0.175 + (moving ? Math.abs(Math.sin(p.bobTime)) * 0.018 : Math.sin(this.elapsed * 1.8) * 0.004);
    const vmTargetZ = -0.34 + p.recoilKickZ + (p.ads ? 0.12 : 0);

    p.viewModel.root.position.x = THREE.MathUtils.damp(p.viewModel.root.position.x, vmTargetX, 16, dt);
    p.viewModel.root.position.y = THREE.MathUtils.damp(p.viewModel.root.position.y, vmTargetY, 16, dt);
    p.viewModel.root.position.z = THREE.MathUtils.damp(p.viewModel.root.position.z, vmTargetZ, 22, dt);
    p.viewModel.root.rotation.x = THREE.MathUtils.damp(
      p.viewModel.root.rotation.x,
      p.reloading ? -0.5 : p.recoilPitch * 2.2,
      14,
      dt,
    );
    p.viewModel.root.rotation.y = THREE.MathUtils.damp(
      p.viewModel.root.rotation.y,
      p.sprinting ? 0.35 : 0,
      12,
      dt,
    );

    p.viewModel.root.visible = true;
    p.viewModel.muzzleFlash.visible = p.muzzleTimer > 0 && p.viewModel.root.visible;
    if (p.muzzleTimer > 0 && p.viewModel.root.visible) {
      p.viewModel.muzzleFlash.position.copy(p.viewModel.muzzlePos[p.weapon]);
      p.viewModel.muzzleFlash.rotation.z = Math.random() * Math.PI;
      const isSuppressed = p.weapon === 'm4' || p.weapon === 'pistol';
      p.viewModel.muzzleFlash.scale.setScalar(
        isSuppressed ? 0.35 + Math.random() * 0.35 : 0.7 + Math.random() * 0.8,
      );
    }

    // Update split-screen world body rig for the OTHER player to see
    if (p.worldRig) {
      p.worldRig.group.visible = p.alive;
      p.worldRig.group.position.set(p.x, p.y, p.z);
      p.worldRig.group.rotation.y = p.yaw + Math.PI;
      if (moving) {
        p.worldRig.walkPhase += dt * 9;
        p.worldRig.leftLeg.rotation.x = Math.sin(p.worldRig.walkPhase) * 0.5;
        p.worldRig.rightLeg.rotation.x = -Math.sin(p.worldRig.walkPhase) * 0.5;
      } else {
        p.worldRig.leftLeg.rotation.x = 0;
        p.worldRig.rightLeg.rotation.x = 0;
      }
      p.worldRig.muzzleFlash.visible = p.muzzleTimer > 0;
    }

    // Check Campaign objectives (stand near beacon to capture/disable/plant C4/hack)
    p.nearObjective = false;
    p.objectiveProgress = 0;
    if (this.mode === 'campaign' && this.objectives.length > 0) {
      for (const obj of this.objectives) {
        if (obj.done) continue;
        const d = Math.hypot(p.x - obj.x, p.z - obj.z);
        if (d < 3.4) {
          p.nearObjective = true;
          p.objectiveActionLabel = OBJECTIVE_ACTION_LABELS[obj.type];
          const murdocBonus =
            obj.type === 'hack' || obj.type === 'intel'
              ? this.allies.some((a) => a.id === 'murdoc' && a.downTimer <= 0 && Math.hypot(a.x - obj.x, a.z - obj.z) < 6)
                ? 0.3
                : 0
              : 0;
          obj.progress = Math.min(1, obj.progress + dt * (0.55 + murdocBonus));
          p.objectiveProgress = obj.progress;
          if (obj.progress >= 1) {
            this.completeObjective(obj);
          }
          break;
        }
      }
    }
  }

  private fireWeapon(p: LocalPlayer): void {
    const def = WEAPONS[p.weapon];
    p.mag[p.weapon] -= 1;
    p.fireCooldown = 1 / def.fireRate;
    p.recoilPitch += def.recoilPitch * (p.ads ? 0.65 : 1);
    p.recoilKickZ += def.recoilKickZ;
    p.muzzleTimer = 0.055;
    ps1Audio.playGunshot(p.weapon);

    const localMpId = p.id === 'p1' ? this.selfMpId : this.selfMpId2;
    if (this.ws && this.ws.readyState === WebSocket.OPEN && localMpId) {
      this.ws.send(JSON.stringify({ type: 'shoot', shooterId: localMpId, weapon: p.weapon }));
    }

    const spread = p.ads ? def.adsSpread : def.spread;

    for (let pellet = 0; pellet < def.pellets; pellet++) {
      _rayOrigin.copy(p.camera.position);
      _rayDir.set(0, 0, -1).applyQuaternion(p.camera.quaternion);
      _rayDir.x += (Math.random() - 0.5) * spread;
      _rayDir.y += (Math.random() - 0.5) * spread;
      _rayDir.z += (Math.random() - 0.5) * spread;
      _rayDir.normalize();

      _raycaster.set(_rayOrigin, _rayDir);
      _raycaster.near = 0.1;
      _raycaster.far = Math.max(def.range, 95);

      // Collect closest wall hit distance
      let maxDist = _raycaster.far;
      const wallHits = _raycaster.intersectObjects(this.wallMeshes, false);
      if (wallHits.length > 0) {
        maxDist = wallHits[0].distance;
        this.spawnSpark(wallHits[0].point, 0xd8d0b8);
      }

      // Check local AI enemies
      const enemyTargets: THREE.Object3D[] = [];
      const meshToEnemy = new Map<THREE.Object3D, LocalEnemy>();
      this.enemies.forEach((en) => {
        if (!en.alive) return;
        en.rig.hitMeshes.forEach((hm) => {
          enemyTargets.push(hm);
          meshToEnemy.set(hm, en);
        });
      });

      const eHits = _raycaster.intersectObjects(enemyTargets, false);
      if (eHits.length > 0 && eHits[0].distance < maxDist) {
        const hit = eHits[0];
        const enemy = meshToEnemy.get(hit.object);
        if (enemy) {
          const isHead = hit.object.userData.hitPart === 'head';
          const dmg = def.damage * (isHead ? 1.8 : 1);
          enemy.hp -= dmg;
          enemy.alerted = true;
          p.hitMarker = 1;
          p.hitHeadshot = isHead;
          ps1Audio.playHitMarker(isHead);
          this.spawnSpark(hit.point, 0xa82e24);
          if (enemy.hp <= 0 && enemy.alive) {
            enemy.alive = false;
            p.kills += 1;
            p.score += isHead ? 150 : 100;
            this.pushKillFeed(p.id.toUpperCase(), enemy.isHeavy ? 'COMMANDER' : 'HOSTILE', def.shortName);
            if (p.id === 'p1') this.cb.onKill?.(isHead, false);
          }
          continue;
        }
      }

      // Check attack gunship helicopters
      if (this.helicopters.length > 0) {
        const heliTargets: THREE.Object3D[] = [];
        const meshToHeli = new Map<THREE.Object3D, HelicopterEntity>();
        this.helicopters.forEach((h) => {
          if (!h.alive) return;
          h.rig.hitMeshes.forEach((hm) => {
            heliTargets.push(hm);
            meshToHeli.set(hm, h);
          });
        });
        if (heliTargets.length > 0) {
          const hHits = _raycaster.intersectObjects(heliTargets, false);
          if (hHits.length > 0 && hHits[0].distance < maxDist) {
            const hit = hHits[0];
            const heli = meshToHeli.get(hit.object);
            if (heli) {
              heli.hp -= def.damage;
              p.hitMarker = 1;
              p.hitHeadshot = false;
              ps1Audio.playHitMarker(false);
              this.spawnSpark(hit.point, 0xf2d16b);
              const pct = Math.max(0.01, heli.hp / heli.maxHp);
              heli.rig.hpBarFill.scale.x = pct;
              if (heli.hp <= 0 && heli.alive) {
                heli.alive = false;
                heli.crashTimer = 0.01;
                p.kills += 1;
                p.score += 300;
                this.spawnExplosion(heli.x, heli.y, heli.z, 2.8);
                ps1Audio.playExplosion();
                this.pushKillFeed(p.id.toUpperCase(), 'GUNSHIP', def.shortName);
                if (p.id === 'p1') this.cb.onKill?.(false, false);
              }
              continue;
            }
          }
        }
      }

      // Check split-screen opponent
      if (this.mode === 'splitscreen' && this.splitSubMode === 'versus') {
        const other = p.id === 'p1' ? this.p2 : this.p1;
        if (other && other.alive && other.worldRig) {
          const oHits = _raycaster.intersectObjects(other.worldRig.hitMeshes, false);
          if (oHits.length > 0 && oHits[0].distance < maxDist) {
            const isHead = oHits[0].object.userData.hitPart === 'head';
            const dmg = def.damage * (isHead ? 1.7 : 1);
            other.hp -= dmg;
            other.damageFlash = 1;
            other.regenDelay = 3.5;
            other.damageAngle = Math.atan2(p.x - other.x, p.z - other.z) - other.yaw;
            p.hitMarker = 1;
            p.hitHeadshot = isHead;
            ps1Audio.playHitMarker(isHead);
            ps1Audio.playDamage();
            this.spawnSpark(oHits[0].point, 0xa82e24);
            if (other.hp <= 0) {
              other.hp = 0;
              other.alive = false;
              other.deaths += 1;
              other.respawnIn = 3.0;
              p.kills += 1;
              this.pushKillFeed(p.id.toUpperCase(), other.id.toUpperCase(), def.shortName);
              if (p.kills >= 10) {
                this.splitWinner = p.id === 'p1' ? 'PLAYER 1' : 'PLAYER 2';
              }
            }
            continue;
          }
        }
      }

      // Check online multiplayer remote opponents (skip teammates; no bots online)
      if (this.mode === 'multiplayer' && localMpId) {
        const selfTeam = this.mpPlayers.find((mp) => mp.id === localMpId)?.team;
        const mpMeshes: THREE.Object3D[] = [];
        const meshToId = new Map<THREE.Object3D, string>();
        this.remoteActors.forEach((actor, id) => {
          if (!actor.alive) return;
          if (selfTeam && actor.team === selfTeam) return;
          actor.rig.hitMeshes.forEach((hm) => {
            mpMeshes.push(hm);
            meshToId.set(hm, id);
          });
        });
        const mHits = _raycaster.intersectObjects(mpMeshes, false);
        if (mHits.length > 0 && mHits[0].distance < maxDist) {
          const hit = mHits[0];
          const victimId = meshToId.get(hit.object);
          if (victimId && this.ws && this.ws.readyState === WebSocket.OPEN) {
            const isHead = hit.object.userData.hitPart === 'head';
            const dmg = Math.round(def.damage * (isHead ? 1.8 : 1));
            p.hitMarker = 1;
            p.hitHeadshot = isHead;
            ps1Audio.playHitMarker(isHead);
            this.spawnSpark(hit.point, 0xa82e24);
            this.ws.send(
              JSON.stringify({
                type: 'hit',
                attackerId: localMpId,
                victimId,
                damage: dmg,
                weaponName: def.shortName,
              }),
            );
          }
        }
      }
    }
  }

  private disposeMesh(mesh: THREE.Mesh): void {
    mesh.geometry?.dispose();
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else {
      mat?.dispose();
    }
  }

  private spawnSpark(pos: THREE.Vector3, colorHex: number): void {
    if (this.sparks.length > 48) {
      const old = this.sparks.shift()!;
      this.fxGroup.remove(old.mesh);
      this.disposeMesh(old.mesh);
    }
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 0.08),
      new THREE.MeshBasicMaterial({ color: colorHex }),
    );
    mesh.position.copy(pos);
    this.fxGroup.add(mesh);
    this.sparks.push({
      mesh,
      vx: (Math.random() - 0.5) * 3.5,
      vy: 1.5 + Math.random() * 2.5,
      vz: (Math.random() - 0.5) * 3.5,
      life: 0.25 + Math.random() * 0.15,
    });
  }

  private updateEnemies(dt: number): void {
    const targets: LocalPlayer[] = [this.p1];
    if (this.p2) targets.push(this.p2);

    let aliveCount = 0;

    this.enemies.forEach((en) => {
      if (!en.alive) {
        if (en.rig.dieProgress < 1) {
          en.rig.dieProgress = Math.min(1, en.rig.dieProgress + dt * 3.2);
          en.rig.bodyGroup.rotation.x = -en.rig.dieProgress * (Math.PI / 2);
          en.rig.bodyGroup.position.y = -en.rig.dieProgress * 0.2;
          en.rig.muzzleFlash.visible = false;
        }
        return;
      }

      aliveCount++;
      en.rig.flashTimer = Math.max(0, en.rig.flashTimer - dt);
      en.rig.muzzleFlash.visible = en.rig.flashTimer > 0;

      // Pick nearest alive player or ally so squadmates share fire with you
      let targetPos: { x: number; z: number } | null = null;
      let targetPlayer: LocalPlayer | null = null;
      let targetAlly: LocalAlly | null = null;
      let bestDist = Infinity;
      targets.forEach((t) => {
        if (!t.alive) return;
        const d = Math.hypot(t.x - en.x, t.z - en.z);
        if (d < bestDist) {
          bestDist = d;
          targetPos = { x: t.x, z: t.z };
          targetPlayer = t;
          targetAlly = null;
        }
      });
      this.allies.forEach((al) => {
        if (al.downTimer > 0) return;
        const d = Math.hypot(al.x - en.x, al.z - en.z);
        if (d < bestDist * 0.92) {
          bestDist = d;
          targetPos = { x: al.x, z: al.z };
          targetPlayer = null;
          targetAlly = al;
        }
      });

      if (!targetPos) return;
      const tPos = targetPos as { x: number; z: number };
      const angleToTarget = Math.atan2(tPos.x - en.x, tPos.z - en.z);

      if (bestDist < 24 || en.alerted) {
        en.alerted = true;
        en.yaw = angleToTarget;

        // Tactical strafe + advance
        en.moveTimer -= dt;
        if (en.moveTimer <= 0) {
          en.moveTimer = 1.4 + Math.random() * 1.8;
          en.strafeDir = -en.strafeDir;
        }

        const dirX = Math.sin(angleToTarget);
        const dirZ = Math.cos(angleToTarget);
        const strafeX = dirZ * en.strafeDir;
        const strafeZ = -dirX * en.strafeDir;

        let mx = strafeX * 0.6;
        let mz = strafeZ * 0.6;
        if (bestDist > 8.5) {
          mx += dirX * 0.85;
          mz += dirZ * 0.85;
        } else if (bestDist < 4.5) {
          mx -= dirX * 0.5;
          mz -= dirZ * 0.5;
        }

        const nx = en.x + mx * en.speed * dt;
        const nz = en.z + mz * en.speed * dt;
        if (!this.isPositionBlocked(nx, en.z, 0.45)) en.x = nx;
        if (!this.isPositionBlocked(en.x, nz, 0.45)) en.z = nz;

        en.rig.walkPhase += dt * 8.5;
        en.rig.leftLeg.rotation.x = Math.sin(en.rig.walkPhase) * 0.45;
        en.rig.rightLeg.rotation.x = -Math.sin(en.rig.walkPhase) * 0.45;

        // Burst fire with line-of-sight check (rebalanced so health drains much slower)
        en.fireTimer -= dt;
        if (en.fireTimer <= 0 && bestDist < 24) {
          const diff = DIFFICULTY_SETTINGS[this.difficulty];
          en.fireTimer = (en.isHeavy ? 1.25 : 1.55 + Math.random() * 0.95) * diff.fireRateMult;
          en.rig.flashTimer = 0.08;
          ps1Audio.playGunshot('m4', true);
          _rayOrigin.set(en.x, 1.35, en.z);
          _rayDir.set(tPos.x - en.x, 0, tPos.z - en.z).normalize();
          _raycaster.set(_rayOrigin, _rayDir);
          _raycaster.far = bestDist;
          const blocked = _raycaster.intersectObjects(this.wallMeshes, false).length > 0;
          if (!blocked) {
            const hitProb = Math.max(0.15, 0.44 - bestDist * 0.015);
            if (Math.random() < hitProb) {
              const dmg = Math.max(2, Math.round((en.isHeavy ? 8 : 5) * diff.enemyDmgMult));
              if (targetPlayer) {
                const tp = targetPlayer as LocalPlayer;
                tp.hp -= dmg;
                tp.damageFlash = 0.78;
                tp.regenDelay = 2.4;
                tp.damageAngle = Math.atan2(en.x - tp.x, en.z - tp.z) - tp.yaw;
                ps1Audio.playDamage();
                if (tp.hp <= 0) {
                  tp.hp = 0;
                  tp.alive = false;
                  tp.deaths += 1;
                  tp.respawnIn = 2.8;
                  this.pushKillFeed(en.isHeavy ? 'COMMANDER' : 'HOSTILE', tp.id.toUpperCase(), 'AKM');
                  if (tp.id === 'p1') this.cb.onDeath?.(false);
                }
              } else if (targetAlly) {
                const ta = targetAlly as LocalAlly;
                ta.hp -= dmg * 1.1;
                if (ta.hp <= 0) {
                  ta.hp = 0;
                  ta.downTimer = 4.5;
                }
              }
            }
          }
        }
      }

      en.rig.group.position.set(en.x, 0, en.z);
      en.rig.group.rotation.y = en.yaw;
    });

    if (this.campaign) {
      const aliveHelis = this.helicopters.filter((h) => h.alive).length;
      const totalAlive = aliveCount + aliveHelis;
      this.campaign.enemiesRemaining = totalAlive;
      const objDone = this.objectives.every((o) => o.done);

      if (totalAlive === 0 && !this.campaign.complete) {
        if (this.campaign.wave < this.campaign.totalWaves) {
          this.waveDelayTimer += dt;
          if (this.waveDelayTimer > 2.2) {
            this.waveDelayTimer = 0;
            this.campaign.wave += 1;
            const missionDef =
              this.missionIndex >= 0 ? CAMPAIGN_MISSIONS[this.missionIndex] : null;
            const heavy = missionDef
              ? missionDef.hasHeavy && this.campaign.wave === this.campaign.totalWaves
              : false;
            const count = missionDef ? missionDef.enemiesPerWave : 5 + this.campaign.wave;
            this.spawnEnemyWave(count, heavy);
            if (!THEME_ATMOSPHERE[this.currentMap.theme].indoor && this.campaign.wave === this.campaign.totalWaves) {
              this.spawnHelicopters(1);
            }
          }
        } else if (objDone || this.objectives.length === 0) {
          this.campaign.complete = true;
          ps1Audio.playObjectiveChime();
          if (this.missionIndex >= 0) {
            this.queueDialogue(CAMPAIGN_MISSIONS[this.missionIndex].outroDialogue);
          }
        }
      }
    }
  }

  private updateAllies(dt: number): void {
    if (this.allies.length === 0) return;

    this.allies.forEach((al) => {
      al.badge.rotation.y += dt * 2.4;
      al.badge.position.y = 2.24 + Math.sin(this.elapsed * 3.2 + al.strafePhase) * 0.08;
      al.rig.flashTimer = Math.max(0, al.rig.flashTimer - dt);
      al.rig.muzzleFlash.visible = al.rig.flashTimer > 0;

      // Briefly kneel & auto-revive if downed instead of dying permanently
      if (al.downTimer > 0) {
        al.downTimer -= dt;
        al.rig.bodyGroup.position.y = -0.36;
        al.rig.bodyGroup.rotation.x = 0.25;
        al.rig.muzzleFlash.visible = false;
        al.badge.visible = Math.sin(this.elapsed * 12) > 0;
        if (al.downTimer <= 0) {
          al.hp = al.maxHp;
          al.rig.bodyGroup.position.y = 0;
          al.rig.bodyGroup.rotation.x = 0;
          al.badge.visible = true;
        }
        return;
      }

      al.hp = Math.min(al.maxHp, al.hp + 6 * dt);
      al.strafePhase += dt * 1.4;

      // Default follow point flanking the player
      const worldAngle = this.p1.yaw + Math.PI + al.offsetAngle;
      let goalX = this.p1.x + Math.sin(worldAngle) * al.offsetDist;
      let goalZ = this.p1.z + Math.cos(worldAngle) * al.offsetDist;

      // Murdoc (tech specialist) moves toward nearby incomplete hack/intel/sabotage nodes
      if (al.role === 'tech') {
        const techObj = this.objectives.find(
          (o) => !o.done && (o.type === 'hack' || o.type === 'intel' || o.type === 'sabotage'),
        );
        if (techObj) {
          const dObjToPlayer = Math.hypot(techObj.x - this.p1.x, techObj.z - this.p1.z);
          if (dObjToPlayer < 16) {
            goalX = techObj.x + 1.25;
            goalZ = techObj.z + 1.25;
            // Murdoc steadily assists progress when right next to the terminal
            const dAllyToObj = Math.hypot(al.x - techObj.x, al.z - techObj.z);
            if (dAllyToObj < 3.6 && this.p1.alive) {
              techObj.progress = Math.min(1, techObj.progress + dt * 0.22);
              if (techObj.progress >= 1) {
                this.completeObjective(techObj);
              }
            }
          }
        }
      }

      const toGoalX = goalX - al.x;
      const toGoalZ = goalZ - al.z;
      const goalDist = Math.hypot(toGoalX, toGoalZ);
      let moved = false;

      if (goalDist > 1.2) {
        const speed = goalDist > 8 ? 6.4 : 4.2;
        const stepX = (toGoalX / goalDist) * speed * dt;
        const stepZ = (toGoalZ / goalDist) * speed * dt;
        if (!this.isPositionBlocked(al.x + stepX, al.z, 0.44)) {
          al.x += stepX;
          moved = true;
        }
        if (!this.isPositionBlocked(al.x, al.z + stepZ, 0.44)) {
          al.z += stepZ;
          moved = true;
        }
        // Subtle anti-stuck warp if player ran very far across the map
        if (goalDist > 26 && !this.isPositionBlocked(this.p1.x + Math.sin(worldAngle) * 2.2, this.p1.z + Math.cos(worldAngle) * 2.2, 0.45)) {
          al.x = this.p1.x + Math.sin(worldAngle) * 2.2;
          al.z = this.p1.z + Math.cos(worldAngle) * 2.2;
        }
      }

      if (moved) {
        al.rig.walkPhase += dt * 9.5;
        al.rig.leftLeg.rotation.x = Math.sin(al.rig.walkPhase) * 0.48;
        al.rig.rightLeg.rotation.x = -Math.sin(al.rig.walkPhase) * 0.48;
      } else {
        al.rig.leftLeg.rotation.x = 0;
        al.rig.rightLeg.rotation.x = 0;
      }

      // Acquire nearest alive enemy or helicopter to shoot
      let bestEnemy: LocalEnemy | null = null;
      let bestHeli: HelicopterEntity | null = null;
      let bestDist = 32;

      for (const en of this.enemies) {
        if (!en.alive) continue;
        const d = Math.hypot(en.x - al.x, en.z - al.z);
        if (d < bestDist) {
          bestDist = d;
          bestEnemy = en;
          bestHeli = null;
        }
      }

      if (!bestEnemy) {
        let heliDist = 48;
        for (const h of this.helicopters) {
          if (!h.alive) continue;
          const d = Math.hypot(h.x - al.x, h.z - al.z);
          if (d < heliDist) {
            heliDist = d;
            bestHeli = h;
          }
        }
      }

      if (bestEnemy) {
        al.yaw = Math.atan2(bestEnemy.x - al.x, bestEnemy.z - al.z);
        al.fireTimer -= dt;
        if (al.fireTimer <= 0) {
          al.fireTimer = 0.65 + Math.random() * 0.55;
          _rayOrigin.set(al.x, 1.35, al.z);
          _rayDir.set(bestEnemy.x - al.x, 0, bestEnemy.z - al.z).normalize();
          _raycaster.set(_rayOrigin, _rayDir);
          _raycaster.far = bestDist;
          const blocked = _raycaster.intersectObjects(this.wallMeshes, false).length > 0;
          if (!blocked) {
            al.rig.flashTimer = 0.08;
            ps1Audio.playGunshot('m4', true);
            const hitProb = Math.max(0.28, 0.72 - bestDist * 0.015);
            if (Math.random() < hitProb) {
              const dmg = al.role === 'assault' ? 18 : 14;
              bestEnemy.hp -= dmg;
              bestEnemy.alerted = true;
              this.spawnSpark(new THREE.Vector3(bestEnemy.x, 1.25, bestEnemy.z), 0xa82e24);
              if (bestEnemy.hp <= 0 && bestEnemy.alive) {
                bestEnemy.alive = false;
                this.pushKillFeed(al.name, bestEnemy.isHeavy ? 'COMMANDER' : 'HOSTILE', 'M4-SD');
              }
            }
          }
        }
      } else if (bestHeli) {
        al.yaw = Math.atan2(bestHeli.x - al.x, bestHeli.z - al.z);
        al.fireTimer -= dt;
        if (al.fireTimer <= 0) {
          al.fireTimer = 0.85 + Math.random() * 0.6;
          al.rig.flashTimer = 0.08;
          ps1Audio.playGunshot('m4', true);
          if (Math.random() < 0.6) {
            bestHeli.hp -= 10;
            this.spawnSpark(new THREE.Vector3(bestHeli.x, bestHeli.y, bestHeli.z), 0xf2d16b);
            bestHeli.rig.hpBarFill.scale.x = Math.max(0.01, bestHeli.hp / bestHeli.maxHp);
            if (bestHeli.hp <= 0 && bestHeli.alive) {
              bestHeli.alive = false;
              bestHeli.crashTimer = 0.01;
              this.spawnExplosion(bestHeli.x, bestHeli.y, bestHeli.z, 2.8);
              ps1Audio.playExplosion();
              this.pushKillFeed(al.name, 'GUNSHIP', 'M4-SD');
            }
          }
        }
      } else if (moved) {
        al.yaw = Math.atan2(toGoalX, toGoalZ);
      } else {
        al.yaw = this.p1.yaw + Math.PI;
      }

      al.rig.group.position.set(al.x, 0, al.z);
      al.rig.group.rotation.y = al.yaw;
    });
  }

  private spawnExplosion(x: number, y: number, z: number, scale = 1.6): void {
    const sphere = new THREE.Mesh(
      new THREE.IcosahedronGeometry(scale * 0.55, 1),
      new THREE.MeshBasicMaterial({
        color: 0xff8a2b,
        transparent: true,
        opacity: 0.92,
      }),
    );
    sphere.position.set(x, y, z);
    this.fxGroup.add(sphere);
    this.explosions.push({ mesh: sphere, life: 0.42, maxLife: 0.42 });

    const count = Math.round(10 * scale);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.18, 0.18),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xffd26a : 0xff5a26 }),
      );
      m.position.set(x, y, z);
      this.fxGroup.add(m);
      this.sparks.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 14,
        vy: 3 + Math.random() * 10,
        vz: (Math.random() - 0.5) * 14,
        life: 0.35 + Math.random() * 0.45,
      });
    }
  }

  private damageLocalPlayerFromAir(amount: number, fromX: number, fromZ: number, weaponLabel: string): void {
    const p = this.p1;
    if (!p.alive) return;
    const diff = DIFFICULTY_SETTINGS[this.difficulty];
    const scaled = Math.max(1, amount * diff.enemyDmgMult);
    p.hp -= scaled;
    p.damageFlash = 1;
    p.regenDelay = 2.4;
    p.damageAngle = Math.atan2(fromX - p.x, fromZ - p.z) - p.yaw;
    ps1Audio.playDamage();
    if (p.hp <= 0) {
      p.hp = 0;
      p.alive = false;
      p.deaths += 1;
      if (this.campaign) {
        this.campaign.failed = true;
      } else {
        p.respawnIn = 2.8;
      }
      this.pushKillFeed('GUNSHIP', p.id.toUpperCase(), weaponLabel);
      this.cb.onDeath?.(false);
    }
  }

  private updateHelicoptersAndProjectiles(dt: number): void {
    const hasAliveHeli = this.helicopters.some((h) => h.alive);
    if (hasAliveHeli) {
      this.rotorSoundTimer -= dt;
      if (this.rotorSoundTimer <= 0) {
        this.rotorSoundTimer = 0.21;
        ps1Audio.playRotorThump();
      }
    }

    for (let i = this.helicopters.length - 1; i >= 0; i--) {
      const h = this.helicopters[i];
      h.rig.mainRotor.rotation.y += dt * 26;
      h.rig.tailRotor.rotation.x += dt * 34;
      h.rig.beaconMat.color.setHex(Math.sin(this.elapsed * 8 + i) > 0.3 ? 0xff3b2f : 0x451210);

      if (!h.alive) {
        // Brief fiery spiral crash before removing
        h.crashTimer += dt;
        h.y -= dt * 7.5;
        h.rig.group.rotation.z += dt * 2.2;
        h.rig.group.rotation.x += dt * 1.1;
        h.rig.group.position.set(h.x, h.y, h.z);
        h.rig.smokeTimer -= dt;
        if (h.rig.smokeTimer <= 0) {
          h.rig.smokeTimer = 0.06;
          this.spawnSpark(new THREE.Vector3(h.x, h.y + 0.8, h.z), 0xff6e2b);
        }
        if (h.y <= 0.8 || h.crashTimer > 1.6) {
          this.spawnExplosion(h.x, Math.max(1.2, h.y), h.z, 3.2);
          ps1Audio.playExplosion();
          this.entityGroup.remove(h.rig.group);
          this.helicopters.splice(i, 1);
        }
        continue;
      }

      // Smooth orbiting flight path above the sector
      h.orbitAngle += h.orbitSpeed * dt;
      h.x = Math.cos(h.orbitAngle) * h.orbitRadius;
      h.z = Math.sin(h.orbitAngle) * h.orbitRadius;
      h.y = h.baseAlt + Math.sin(this.elapsed * 1.4 + i) * 0.9;

      // Turn nose gently toward player so chin turret and wing pods line up
      const toPx = this.p1.x - h.x;
      const toPz = this.p1.z - h.z;
      const desiredYaw = Math.atan2(toPx, toPz);
      let dYaw = desiredYaw - h.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      h.yaw += dYaw * Math.min(1, dt * 2.4);

      h.rig.group.position.set(h.x, h.y, h.z);
      h.rig.group.rotation.set(0.14, h.yaw, h.orbitSpeed > 0 ? -0.18 : 0.18);

      // Keep HP bar facing player horizontally
      h.rig.flashTimer = Math.max(0, h.rig.flashTimer - dt);
      h.rig.muzzleFlash.visible = h.rig.flashTimer > 0;

      // Damage smoke when below 55% HP
      if (h.hp < h.maxHp * 0.55) {
        h.rig.smokeTimer -= dt;
        if (h.rig.smokeTimer <= 0) {
          h.rig.smokeTimer = 0.09;
          const puff = new THREE.Mesh(
            new THREE.BoxGeometry(0.42, 0.42, 0.42),
            new THREE.MeshBasicMaterial({ color: 0x383836, transparent: true, opacity: 0.72 }),
          );
          puff.position.set(h.x + (Math.random() - 0.5), h.y + 0.9, h.z + (Math.random() - 0.5));
          this.fxGroup.add(puff);
          this.sparks.push({ mesh: puff, vx: 0, vy: 2.2, vz: 0, life: 0.65 });
        }
      }

      if (!this.p1.alive || this.campaign?.complete) continue;

      const diff = DIFFICULTY_SETTINGS[this.difficulty];
      // 1) Chin Machine Gun burst fire
      if (h.burstLeft > 0) {
        h.burstTick -= dt;
        if (h.burstTick <= 0) {
          h.burstTick = 0.16;
          h.burstLeft -= 1;
          h.rig.flashTimer = 0.09;
          ps1Audio.playHeliMachineGun();
          const gunWorld = new THREE.Vector3(0, -0.82, 4.0)
            .applyEuler(h.rig.group.rotation)
            .add(h.rig.group.position);
          const aimX = this.p1.x + (Math.random() - 0.5) * 2.4;
          const aimY = this.p1.y + 1.0 + (Math.random() - 0.5) * 0.8;
          const aimZ = this.p1.z + (Math.random() - 0.5) * 2.4;
          const dir = new THREE.Vector3(aimX - gunWorld.x, aimY - gunWorld.y, aimZ - gunWorld.z).normalize();
          const speed = 38;
          const tracer = new THREE.Mesh(
            new THREE.BoxGeometry(0.11, 0.11, 1.15),
            new THREE.MeshBasicMaterial({ color: 0xffe07d }),
          );
          tracer.position.copy(gunWorld);
          tracer.lookAt(gunWorld.x + dir.x, gunWorld.y + dir.y, gunWorld.z + dir.z);
          this.fxGroup.add(tracer);
          this.projectiles.push({
            mesh: tracer,
            kind: 'tracer',
            x: gunWorld.x,
            y: gunWorld.y,
            z: gunWorld.z,
            vx: dir.x * speed,
            vy: dir.y * speed,
            vz: dir.z * speed,
            damage: 4,
            life: 2.2,
            trailTimer: 0,
          });
        }
      } else {
        h.gunCooldown -= dt;
        if (h.gunCooldown <= 0) {
          h.gunCooldown = (3.4 + Math.random() * 1.6) * diff.fireRateMult;
          h.burstLeft = 3;
          h.burstTick = 0.02;
        }
      }

      // 2) Wing-Pod Missile launches
      h.missileCooldown -= dt;
      if (h.missileCooldown <= 0) {
        h.missileCooldown = (6.8 + Math.random() * 2.4) * diff.fireRateMult;
        const side = h.missileSide;
        h.missileSide = -side;
        ps1Audio.playMissileLaunch();
        const podWorld = new THREE.Vector3(side * 2.05, -0.32, 1.35)
          .applyEuler(h.rig.group.rotation)
          .add(h.rig.group.position);
        const dir = new THREE.Vector3(
          this.p1.x - podWorld.x,
          this.p1.y + 0.6 - podWorld.y,
          this.p1.z - podWorld.z,
        ).normalize();
        const speed = 22;
        const missileGeo = new THREE.ConeGeometry(0.18, 0.95, 6);
        missileGeo.rotateX(Math.PI / 2);
        const missile = new THREE.Mesh(
          missileGeo,
          new THREE.MeshBasicMaterial({ color: 0xff5a2e }),
        );
        missile.position.copy(podWorld);
        missile.lookAt(podWorld.x + dir.x, podWorld.y + dir.y, podWorld.z + dir.z);
        this.fxGroup.add(missile);
        this.projectiles.push({
          mesh: missile,
          kind: 'missile',
          x: podWorld.x,
          y: podWorld.y,
          z: podWorld.z,
          vx: dir.x * speed,
          vy: dir.y * speed,
          vz: dir.z * speed,
          damage: 13,
          life: 4.5,
          trailTimer: 0,
        });
      }
    }

    // Update flying tracers & missiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.z += pr.vz * dt;
      pr.mesh.position.set(pr.x, pr.y, pr.z);

      if (pr.kind === 'missile') {
        pr.trailTimer -= dt;
        if (pr.trailTimer <= 0) {
          pr.trailTimer = 0.03;
          const spark = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.18, 0.18),
            new THREE.MeshBasicMaterial({ color: Math.random() > 0.4 ? 0xffae42 : 0x5c5852 }),
          );
          spark.position.set(pr.x, pr.y, pr.z);
          this.fxGroup.add(spark);
          this.sparks.push({ mesh: spark, vx: 0, vy: 0.4, vz: 0, life: 0.25 });
        }
      }

      const dPlayer = Math.hypot(pr.x - this.p1.x, pr.y - (this.p1.y + 1.1), pr.z - this.p1.z);
      const hitGround = pr.y <= 0.15;
      const hitDirect = dPlayer < (pr.kind === 'missile' ? 1.5 : 0.95);

      if (hitGround || hitDirect || pr.life <= 0) {
        if (pr.kind === 'missile') {
          this.spawnExplosion(pr.x, Math.max(0.4, pr.y), pr.z, 2.0);
          ps1Audio.playExplosion();
          const splashDist = Math.hypot(pr.x - this.p1.x, pr.z - this.p1.z);
          if (splashDist < 4.2 && this.p1.y < 3.0) {
            const falloff = 1 - splashDist / 4.6;
            this.damageLocalPlayerFromAir(pr.damage * falloff, pr.x, pr.z, 'MISSILE');
          }
        } else if (hitDirect) {
          this.damageLocalPlayerFromAir(pr.damage, pr.x, pr.z, 'MG-30');
        } else if (hitGround) {
          this.spawnSpark(new THREE.Vector3(pr.x, 0.2, pr.z), 0xd8c89e);
        }
        this.fxGroup.remove(pr.mesh);
        this.disposeMesh(pr.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // Update explosion spheres
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.life -= dt;
      const t = 1 - Math.max(0, ex.life / ex.maxLife);
      const s = 1 + t * 2.8;
      ex.mesh.scale.set(s, s, s);
      const mat = ex.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - t) * 0.9;
      if (ex.life <= 0) {
        this.fxGroup.remove(ex.mesh);
        this.disposeMesh(ex.mesh);
        this.explosions.splice(i, 1);
      }
    }
  }

  private pushKillFeed(killer: string, victim: string, weapon: string): void {
    this.killFeed.unshift({
      id: Math.random().toString(36).slice(2, 8),
      killer,
      victim,
      weapon,
      time: Date.now(),
    });
    if (this.killFeed.length > 5) this.killFeed.pop();
  }

  private updateWorldEffects(dt: number): void {
    // Flickering lamps
    for (let i = 0; i < this.flickerLights.length; i++) {
      const fl = this.flickerLights[i];
      const wave = Math.sin(this.elapsed * 7.2 + fl.seed) * Math.sin(this.elapsed * 19.3 + fl.seed * 2.1);
      fl.light.intensity = fl.base * (wave > 0.72 ? 0.25 : 0.85 + wave * 0.15);
    }

    // Objective beacon rotation
    for (let i = 0; i < this.objectives.length; i++) {
      const cap = this.objectives[i].group.getObjectByName('beaconCap');
      if (cap) cap.rotation.y += dt * 1.8;
    }

    // Falling ash / drizzle
    if (this.weatherPoints) {
      const attr = this.weatherPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const fallSpeed = this.currentMap.theme === 'town' ? 6.5 : this.currentMap.theme === 'bunker' ? 0.45 : 1.3;
      const maxH = this.currentMap.theme === 'bunker' ? 4.8 : 14;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) - fallSpeed * dt;
        let x = attr.getX(i) + Math.sin(this.elapsed + i) * 0.35 * dt;
        if (y < 0) y = maxH;
        attr.setXY(i, x, y);
      }
      attr.needsUpdate = true;
    }

    // Spark particles
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        this.fxGroup.remove(sp.mesh);
        this.disposeMesh(sp.mesh);
        this.sparks.splice(i, 1);
        continue;
      }
      sp.vy -= 12 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
    }

    // Secret doors animation, prompts, crying man sobbing & rocking
    this.activeSecretPrompt = null;
    this.inPaddedRoom = false;
    for (const door of this.secretDoors) {
      if (door.unlocked && door.openProgress < 1) {
        door.openProgress = Math.min(1, door.openProgress + dt * 1.4);
        door.doorMesh.position.y = 1.6 + door.openProgress * 3.1;
      }
      const dist = Math.hypot(this.p1.x - door.doorX, this.p1.z - door.doorZ);
      if (dist < 4.5 && !door.unlocked) {
        this.activeSecretPrompt = {
          id: door.id,
          label: door.label,
          requiresCode: door.requiresCode,
          unlocked: door.unlocked,
        };
      }
      const inside =
        door.unlocked &&
        this.p1.x >= door.roomBounds.minX &&
        this.p1.x <= door.roomBounds.maxX &&
        this.p1.z >= door.roomBounds.minZ &&
        this.p1.z <= door.roomBounds.maxZ;
      if (inside) {
        if (door.id === 'padded_2877') this.inPaddedRoom = true;
        if (!door.enteredOnce) {
          door.enteredOnce = true;
          this.queueDialogue([door.dialogueOnEnter]);
          // Refill reserve ammo as a reward in hidden rooms
          if (door.id !== 'padded_2877') {
            this.p1.reserve.m4 = Math.min(240, this.p1.reserve.m4 + 60);
            this.p1.reserve.pistol = Math.min(96, this.p1.reserve.pistol + 24);
          }
        }
      }
    }

    if (this.cryingManRig) {
      this.cryingManRig.torsoGroup.rotation.x = 0.42 + Math.sin(this.elapsed * 3.6) * 0.08;
      this.cryingManRig.headGroup.rotation.x = 0.52 + Math.sin(this.elapsed * 5.2) * 0.06;
      this.cryingManRig.headGroup.rotation.z = Math.sin(this.elapsed * 2.1) * 0.08;
      if (this.inPaddedRoom && !this.paused) {
        this.sobTimer -= dt;
        if (this.sobTimer <= 0) {
          this.sobTimer = 2.6 + Math.random() * 1.4;
          ps1Audio.playSobCue();
        }
      }
    }
  }

  private renderScene(): void {
    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    const rw = size.x;
    const rh = size.y;

    if (this.mode === 'menu') {
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, rw, rh);
      const radius = this.currentMap.theme === 'bunker' ? 12 : 20;
      const ang = this.elapsed * 0.14;
      const camY = this.currentMap.theme === 'bunker' ? 2.6 : 5.8;
      this.menuCamera.position.set(Math.cos(ang) * radius, camY, Math.sin(ang) * radius);
      this.menuCamera.lookAt(0, this.currentMap.theme === 'bunker' ? 1.5 : 1.8, 0);
      this.menuCamera.aspect = rw / Math.max(1, rh);
      this.menuCamera.updateProjectionMatrix();
      this.renderer.render(this.scene, this.menuCamera);
      return;
    }

    if (this.p2) {
      this.renderer.setScissorTest(true);

      if (this.splitOrientation === 'horizontal') {
        const halfH = Math.floor(rh / 2);
        // P1 top half
        this.p1.camera.aspect = rw / Math.max(1, halfH);
        this.p1.camera.updateProjectionMatrix();
        if (this.p1.worldRig) this.p1.worldRig.group.visible = false;
        if (this.p2.worldRig) this.p2.worldRig.group.visible = this.p2.alive;
        this.renderer.setViewport(0, halfH, rw, rh - halfH);
        this.renderer.setScissor(0, halfH, rw, rh - halfH);
        this.renderer.render(this.scene, this.p1.camera);

        // P2 bottom half
        this.p2.camera.aspect = rw / Math.max(1, halfH);
        this.p2.camera.updateProjectionMatrix();
        if (this.p2.worldRig) this.p2.worldRig.group.visible = false;
        if (this.p1.worldRig) this.p1.worldRig.group.visible = this.p1.alive;
        this.renderer.setViewport(0, 0, rw, halfH);
        this.renderer.setScissor(0, 0, rw, halfH);
        this.renderer.render(this.scene, this.p2.camera);
      } else {
        const halfW = Math.floor(rw / 2);
        // P1 left half
        this.p1.camera.aspect = halfW / Math.max(1, rh);
        this.p1.camera.updateProjectionMatrix();
        if (this.p1.worldRig) this.p1.worldRig.group.visible = false;
        if (this.p2.worldRig) this.p2.worldRig.group.visible = this.p2.alive;
        this.renderer.setViewport(0, 0, halfW, rh);
        this.renderer.setScissor(0, 0, halfW, rh);
        this.renderer.render(this.scene, this.p1.camera);

        // P2 right half
        this.p2.camera.aspect = (rw - halfW) / Math.max(1, rh);
        this.p2.camera.updateProjectionMatrix();
        if (this.p2.worldRig) this.p2.worldRig.group.visible = false;
        if (this.p1.worldRig) this.p1.worldRig.group.visible = this.p1.alive;
        this.renderer.setViewport(halfW, 0, rw - halfW, rh);
        this.renderer.setScissor(halfW, 0, rw - halfW, rh);
        this.renderer.render(this.scene, this.p2.camera);
      }
      this.renderer.setScissorTest(false);
      return;
    }

    // Single viewport (Campaign / Online Multiplayer)
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, rw, rh);
    this.p1.camera.aspect = rw / Math.max(1, rh);
    this.p1.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.p1.camera);
  }

  private playerToHud(p: LocalPlayer): PlayerHudState {
    const def = WEAPONS[p.weapon];
    return {
      hp: Math.ceil(p.hp),
      maxHp: p.maxHp,
      ammo: p.mag[p.weapon],
      reserve: p.reserve[p.weapon],
      weapon: p.weapon,
      reloading: p.reloading,
      reloadProgress: p.reloading ? 1 - Math.max(0, p.reloadTimer / def.reloadTime) : 0,
      ads: p.ads,
      sprinting: p.sprinting,
      crouching: p.crouching,
      kills: p.kills,
      deaths: p.deaths,
      hitMarker: p.hitMarker,
      hitHeadshot: p.hitHeadshot,
      damageFlash: p.damageFlash,
      damageAngle: p.damageAngle,
      alive: p.alive,
      respawnIn: Math.max(0, p.respawnIn),
      score: p.score,
      nearObjective: p.nearObjective,
      objectiveProgress: p.objectiveProgress,
      objectiveActionLabel: p.objectiveActionLabel,
      x: p.x,
      z: p.z,
      yaw: p.yaw,
    };
  }

  private emitSnapshot(): void {
    const blips: RadarBlip[] = [];
    this.enemies.forEach((e) => {
      if (e.alive) blips.push({ x: e.x, z: e.z, kind: 'enemy' });
    });
    this.helicopters.forEach((h) => {
      if (h.alive) blips.push({ x: h.x, z: h.z, kind: 'enemy' });
    });
    this.allies.forEach((a) => {
      if (a.downTimer <= 0) blips.push({ x: a.x, z: a.z, kind: 'player' });
    });
    this.objectives.forEach((o) => {
      if (!o.done) blips.push({ x: o.x, z: o.z, kind: 'objective' });
    });
    if (this.mode === 'multiplayer') {
      const selfTeam = this.mpPlayers.find((mp) => mp.id === this.selfMpId)?.team;
      this.mpPlayers.forEach((mp) => {
        if (mp.id !== this.selfMpId && mp.id !== this.selfMpId2 && mp.alive) {
          blips.push({
            x: mp.x,
            z: mp.z,
            kind: selfTeam && mp.team === selfTeam ? 'player' : 'enemy',
          });
        }
      });
    }
    if (this.p2 && this.p2.alive) {
      blips.push({ x: this.p2.x, z: this.p2.z, kind: 'player' });
    }

    this.cb.onSnapshot({
      mode: this.mode,
      pointerLocked: this.pointerLocked,
      paused: this.paused,
      mapId: this.currentMap.id,
      mapName: this.currentMap.name,
      p1: this.playerToHud(this.p1),
      p2: this.p2 ? this.playerToHud(this.p2) : undefined,
      blips,
      killFeed: this.killFeed,
      campaign: this.campaign ? { ...this.campaign } : undefined,
      activeDialogue: this.activeDialogue,
      mpPlayers: this.mpPlayers,
      mpSelfId: this.selfMpId,
      mpTeamScores: this.mpTeamScores,
      mpWinner: this.mpWinner,
      mpTimeLeft: this.mpTimeLeft,
      mpKillLimit: this.mpKillLimit,
      splitSubMode: this.splitSubMode,
      splitWinner: this.splitWinner,
      secretPrompt: this.activeSecretPrompt,
      foundSecrets: Array.from(this.foundSecrets),
      inPaddedRoom: this.inPaddedRoom,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    this.updateWorldEffects(dt);

    if (this.mode !== 'menu' && !this.paused) {
      this.updateDialogue(dt);
      this.updatePlayer(this.p1, dt);
      if (this.p2) this.updatePlayer(this.p2, dt);

      if (this.mode === 'campaign' || this.mode === 'splitscreen') {
        this.updateEnemies(dt);
        this.updateAllies(dt);
        this.updateHelicoptersAndProjectiles(dt);
      }

      if (this.mode === 'multiplayer') {
        // Interpolate remote player rigs smoothly
        this.remoteActors.forEach((actor) => {
          actor.rig.group.position.x = THREE.MathUtils.damp(actor.rig.group.position.x, actor.targetX, 14, dt);
          actor.rig.group.position.z = THREE.MathUtils.damp(actor.rig.group.position.z, actor.targetZ, 14, dt);
          actor.rig.group.rotation.y = actor.targetYaw;
          actor.rig.flashTimer = Math.max(0, actor.rig.flashTimer - dt);
          actor.rig.muzzleFlash.visible = actor.rig.flashTimer > 0;
        });

        this.mpSendAccum += dt;
        if (this.mpSendAccum >= 0.05 && this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.mpSendAccum = 0;
          if (this.selfMpId) {
            this.ws.send(
              JSON.stringify({
                type: 'move',
                id: this.selfMpId,
                x: this.p1.x,
                y: this.p1.y,
                z: this.p1.z,
                yaw: this.p1.yaw + Math.PI,
                pitch: this.p1.pitch,
                weapon: this.p1.weapon,
                skinId: this.equippedSkinId,
                gunSkinId: this.equippedGunSkinId,
              }),
            );
          }
          if (this.p2 && this.selfMpId2) {
            this.ws.send(
              JSON.stringify({
                type: 'move',
                id: this.selfMpId2,
                x: this.p2.x,
                y: this.p2.y,
                z: this.p2.z,
                yaw: this.p2.yaw + Math.PI,
                pitch: this.p2.pitch,
                weapon: this.p2.weapon,
              }),
            );
          }
        }
      }
    }

    this.renderScene();

    this.snapshotAccum += dt;
    if (this.snapshotAccum >= 0.065) {
      this.snapshotAccum = 0;
      if (this.mode !== 'menu') {
        this.emitSnapshot();
      }
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.disconnectMultiplayer();
    ps1Audio.stopDialogue();

    window.removeEventListener('keydown', this.keyDownHandler);
    window.removeEventListener('keyup', this.keyUpHandler);
    window.removeEventListener('mousemove', this.mouseMoveHandler);
    this.renderer.domElement.removeEventListener('mousedown', this.mouseDownHandler);
    window.removeEventListener('mouseup', this.mouseUpHandler);
    window.removeEventListener('wheel', this.wheelHandler);
    document.removeEventListener('pointerlockchange', this.pointerLockHandler);
    window.removeEventListener('resize', this.resizeHandler);
    this.renderer.domElement.removeEventListener('contextmenu', this.contextMenuHandler);

    this.textures?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
