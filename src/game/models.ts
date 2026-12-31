import * as THREE from 'three';
import { applyPs1VertexSnap } from './ps1Textures';
import { MissionObjectiveType, WeaponId } from './types';

export interface SoldierRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  head: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  gunGroup: THREE.Group;
  muzzleFlash: THREE.Mesh;
  hitMeshes: THREE.Mesh[];
  walkPhase: number;
  flashTimer: number;
  dieProgress: number;
}

/**
 * Generates an N64-era 64x64 procedural BDU camouflage & tactical webbing texture.
 */
function createCamoTexture(baseHex: number, isHeavy: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const col = new THREE.Color(baseHex);
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);

  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 64, 64);

  // Subtle organic N64 woodland / urban camo blotches
  const dark = `rgba(${Math.max(0, r - 32)},${Math.max(0, g - 30)},${Math.max(0, b - 28)},0.75)`;
  const light = `rgba(${Math.min(255, r + 24)},${Math.min(255, g + 22)},${Math.min(255, b + 18)},0.45)`;
  const accent = isHeavy ? 'rgba(20,18,18,0.65)' : 'rgba(54,48,38,0.45)';

  for (let i = 0; i < 24; i++) {
    const x = ((i * 29) % 64);
    const y = ((i * 19) % 64);
    const w = 8 + (i % 4) * 4;
    const h = 5 + (i % 3) * 4;
    ctx.fillStyle = i % 3 === 0 ? dark : i % 3 === 1 ? light : accent;
    ctx.fillRect(x, y, w, h);
  }

  // Cloth crease lines & seam shading
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 18, 64, 2);
  ctx.fillRect(0, 42, 64, 2);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(0, 20, 64, 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter; // Classic N64 soft bilinear texture filtering
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Generates a realistic low-res N64 GoldenEye / Delta Force style human face texture.
 * Enemies look like real hardened soldiers (never glowing robots).
 */
function createFaceTexture(isEnemy: boolean, crying = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  if (crying) {
    grad.addColorStop(0, '#c8beb6');
    grad.addColorStop(0.55, '#b6aba2');
    grad.addColorStop(1, '#7a7069');
  } else {
    grad.addColorStop(0, isEnemy ? '#a6876d' : '#b29379');
    grad.addColorStop(0.55, isEnemy ? '#92755e' : '#9c8068');
    grad.addColorStop(1, '#5e4b3c');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  // Natural stubble / jaw contour
  ctx.fillStyle = isEnemy ? 'rgba(42,32,26,0.34)' : 'rgba(54,42,34,0.24)';
  ctx.fillRect(14, 41, 36, 18);

  // Brow lines
  ctx.fillStyle = 'rgba(32,22,16,0.72)';
  ctx.fillRect(19, 20, 10, 3);
  ctx.fillRect(35, 20, 10, 3);

  // Human eyes (clear sclera + natural dark irises)
  ctx.fillStyle = '#ddd8d0';
  ctx.fillRect(20, 25, 9, 4);
  ctx.fillRect(35, 25, 9, 4);
  ctx.fillStyle = isEnemy ? '#2c221b' : '#242b26';
  ctx.fillRect(23, 25, 4, 4);
  ctx.fillRect(37, 25, 4, 4);

  // Tear streaks for the crying man in Room 2877
  if (crying) {
    ctx.fillStyle = 'rgba(130,175,215,0.78)';
    ctx.fillRect(23, 29, 3, 18);
    ctx.fillRect(38, 29, 3, 19);
    ctx.fillStyle = 'rgba(92,58,52,0.72)';
    ctx.fillRect(24, 44, 16, 4); // quivering open sobbing mouth
  } else {
    // Nose bridge highlight & nostrils shadow
    ctx.fillStyle = 'rgba(240,218,195,0.32)';
    ctx.fillRect(30, 25, 4, 12);
    ctx.fillStyle = 'rgba(38,24,18,0.52)';
    ctx.fillRect(29, 36, 6, 3);
    // Natural mouth line
    ctx.fillStyle = 'rgba(66,38,32,0.78)';
    ctx.fillRect(25, 44, 14, 2);
  }

  // Subtle cheekbone dust/scar instead of robotic face mask
  if (isEnemy && !crying) {
    ctx.fillStyle = 'rgba(48,38,30,0.28)';
    ctx.fillRect(15, 31, 9, 3);
    ctx.fillRect(40, 31, 9, 3);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

const camoTexCache = new Map<string, THREE.CanvasTexture>();
let friendlyFaceTex: THREE.CanvasTexture | null = null;
let enemyFaceTex: THREE.CanvasTexture | null = null;

function getCachedCamo(hex: number, isHeavy: boolean): THREE.CanvasTexture {
  const key = `${hex}-${isHeavy}`;
  let tex = camoTexCache.get(key);
  if (!tex) {
    tex = createCamoTexture(hex, isHeavy);
    camoTexCache.set(key, tex);
  }
  return tex;
}

function getCachedFace(isEnemy: boolean): THREE.CanvasTexture {
  if (isEnemy) {
    if (!enemyFaceTex) enemyFaceTex = createFaceTexture(true);
    return enemyFaceTex;
  }
  if (!friendlyFaceTex) friendlyFaceTex = createFaceTexture(false);
  return friendlyFaceTex;
}

/**
 * Builds a realistic N64-era (GoldenEye / Perfect Dark / Delta Force 1)
 * low-poly tactical soldier using tapered cylindrical/octagonal limbs,
 * sculpted torso & armored vest, textured face, PASGT helmet, NVG mount,
 * shoulder pads, knee pads, combat boots, and two-handed rifle grip.
 * Pivoted at ground center (y = 0).
 */
export function buildSoldierModel(
  uniformColor: number,
  gearColor: number,
  visorColor: number,
  jitterUniform: { value: number },
  isHeavy = false,
  headgearStyle?: 'helmet' | 'cap' | 'beanie' | 'beret',
): SoldierRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const scale = isHeavy ? 1.15 : 1.0;
  bodyGroup.scale.setScalar(scale);

  const isEnemy = visorColor === 0xc95a32 || visorColor === 0xd93829 || isHeavy;

  const uniformMat = new THREE.MeshStandardMaterial({
    map: getCachedCamo(uniformColor, isHeavy),
    roughness: 0.9,
    metalness: 0.04,
    flatShading: false, // N64 Gouraud-style smooth vertex shading
  });
  const gearMat = new THREE.MeshStandardMaterial({
    color: gearColor,
    roughness: 0.72,
    metalness: 0.2,
    flatShading: false,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x1d1c1b,
    roughness: 0.62,
    metalness: 0.14,
    flatShading: false,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    map: getCachedFace(isEnemy),
    roughness: 0.86,
    metalness: 0.02,
    flatShading: false,
  });
  const neckMat = new THREE.MeshStandardMaterial({
    color: isEnemy ? 0x8d715c : 0x987c65,
    roughness: 0.9,
    metalness: 0.0,
    flatShading: false,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x242829,
    roughness: 0.42,
    metalness: 0.72,
    flatShading: false,
  });
  // Realistic non-glowing dark polycarbonate/tinted glasses (no robot glowing eyes!)
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x262d30,
    roughness: 0.25,
    metalness: 0.4,
    flatShading: false,
  });

  [uniformMat, gearMat, leatherMat, skinMat, neckMat, metalMat].forEach((m) =>
    applyPs1VertexSnap(m, jitterUniform),
  );

  // --- Articulated Tapered Legs (Hip Pivot at y = 0.84) ---
  const buildLeg = (side: -1 | 1): THREE.Mesh => {
    const thighGeo = new THREE.CylinderGeometry(0.115, 0.09, 0.44, 6);
    thighGeo.scale(0.95, 1, 1.05);
    thighGeo.translate(0, -0.22, 0);
    const leg = new THREE.Mesh(thighGeo, uniformMat);
    leg.position.set(side * 0.125, 0.84, 0);

    // Knee pad
    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.08), gearMat);
    knee.position.set(0, -0.42, 0.075);
    leg.add(knee);

    // Tapered shin/calf
    const shinGeo = new THREE.CylinderGeometry(0.086, 0.068, 0.36, 6);
    const shin = new THREE.Mesh(shinGeo, uniformMat);
    shin.position.set(0, -0.58, -0.01);
    leg.add(shin);

    // Sculpted combat boot (sole + ankle collar + angled toe cap)
    const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.078, 0.12, 6), leatherMat);
    ankle.position.set(0, -0.75, 0);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.1, 0.26), leatherMat);
    foot.position.set(0, -0.79, 0.055);
    leg.add(ankle, foot);

    // Thigh holster / cargo pouch on outer thigh
    if (side === 1) {
      const holster = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.17, 0.11), leatherMat);
      holster.position.set(0.115, -0.2, 0);
      leg.add(holster);
    } else {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.12), gearMat);
      pouch.position.set(-0.11, -0.19, 0);
      leg.add(pouch);
    }

    return leg;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  // --- Pelvis / Utility Belt ---
  const pelvisGeo = new THREE.CylinderGeometry(0.21, 0.195, 0.18, 7);
  pelvisGeo.scale(1.1, 1, 0.78);
  const pelvis = new THREE.Mesh(pelvisGeo, uniformMat);
  pelvis.position.set(0, 0.87, 0);
  bodyGroup.add(pelvis);

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.225, 0.22, 0.075, 7),
    leatherMat,
  );
  belt.scale.set(1.1, 1, 0.82);
  belt.position.set(0, 0.94, 0);
  bodyGroup.add(belt);

  // --- Tapered Human Torso (V-taper shoulders -> waist) ---
  const torsoGeo = new THREE.CylinderGeometry(0.265, 0.195, 0.52, 7);
  torsoGeo.scale(1.12, 1, 0.76);
  const torso = new THREE.Mesh(torsoGeo, uniformMat);
  torso.position.set(0, 1.21, 0);
  bodyGroup.add(torso);

  // Tactical plate carrier / armored flak vest
  const vestGeo = new THREE.CylinderGeometry(0.255, 0.22, 0.41, 6);
  vestGeo.scale(1.06, 1, 0.84);
  const vest = new THREE.Mesh(vestGeo, gearMat);
  vest.position.set(0, 1.22, 0.01);
  bodyGroup.add(vest);

  // Front ammo magazine pouches
  for (let i = -1; i <= 1; i++) {
    const magPouch = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.14, 0.065), leatherMat);
    magPouch.position.set(i * 0.105, 1.12, 0.205);
    vest.add(magPouch);
  }

  // Radio pack & short whip antenna on back
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.34, 0.14), gearMat);
  pack.position.set(0, 1.23, -0.2);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.42, 4), metalMat);
  antenna.position.set(0.1, 0.32, -0.02);
  antenna.rotation.x = -0.1;
  pack.add(antenna);
  bodyGroup.add(pack);

  // Armored shoulder pauldrons & tapered arms in firing stance
  const shoulderGeo = new THREE.SphereGeometry(0.105, 6, 5);
  const lShoulder = new THREE.Mesh(shoulderGeo, gearMat);
  lShoulder.scale.set(1.0, 0.9, 1.05);
  lShoulder.position.set(-0.275, 1.38, 0.02);
  const rShoulder = new THREE.Mesh(shoulderGeo, gearMat);
  rShoulder.scale.set(1.0, 0.9, 1.05);
  rShoulder.position.set(0.275, 1.38, 0.02);
  bodyGroup.add(lShoulder, rShoulder);

  const upperArmGeo = new THREE.CylinderGeometry(0.072, 0.062, 0.28, 6);
  const foreArmGeo = new THREE.CylinderGeometry(0.058, 0.048, 0.26, 6);
  const handGeo = new THREE.BoxGeometry(0.068, 0.065, 0.085);

  // Left arm reaching forward under rifle handguard
  const lArmGroup = new THREE.Group();
  lArmGroup.position.set(-0.275, 1.37, 0.02);
  const lUpper = new THREE.Mesh(upperArmGeo, uniformMat);
  lUpper.position.set(0.06, -0.11, 0.09);
  lUpper.rotation.x = -0.78;
  lUpper.rotation.z = 0.42;
  const lFore = new THREE.Mesh(foreArmGeo, uniformMat);
  lFore.position.set(0.24, -0.17, 0.28);
  lFore.rotation.x = -1.35;
  lFore.rotation.z = 0.95;
  const lHand = new THREE.Mesh(handGeo, leatherMat);
  lHand.position.set(0.38, -0.17, 0.37);
  lArmGroup.add(lUpper, lFore, lHand);
  bodyGroup.add(lArmGroup);

  // Right arm tucked at grip/trigger
  const rArmGroup = new THREE.Group();
  rArmGroup.position.set(0.275, 1.37, 0.02);
  const rUpper = new THREE.Mesh(upperArmGeo, uniformMat);
  rUpper.position.set(-0.02, -0.12, 0.05);
  rUpper.rotation.x = -0.48;
  rUpper.rotation.z = -0.15;
  const rFore = new THREE.Mesh(foreArmGeo, uniformMat);
  rFore.position.set(-0.07, -0.2, 0.19);
  rFore.rotation.x = -1.42;
  const rHand = new THREE.Mesh(handGeo, leatherMat);
  rHand.position.set(-0.085, -0.19, 0.31);
  rArmGroup.add(rUpper, rFore, rHand);
  bodyGroup.add(rArmGroup);

  // --- Sculpted N64 Head, Neck, PASGT Helmet & Tactical Goggles ---
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.09, 0.14, 6), neckMat);
  neck.position.set(0, 1.49, 0);
  bodyGroup.add(neck);

  // Faceted low-poly oval head (rotated so face texture UV center faces +Z)
  const headGeo = new THREE.CylinderGeometry(0.118, 0.096, 0.25, 8);
  headGeo.scale(0.95, 1.0, 1.06);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.set(0, 1.62, 0.01);
  head.rotation.y = Math.PI; // Align face center forward (+Z)
  bodyGroup.add(head);

  // Natural nose bridge visible on all human soldiers
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.06, 4), neckMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.615, 0.128);
  bodyGroup.add(nose);

  // Subtle ears so the silhouette reads clearly human from angles
  const earGeo = new THREE.BoxGeometry(0.032, 0.075, 0.045);
  const earL = new THREE.Mesh(earGeo, neckMat);
  earL.position.set(-0.12, 1.62, 0);
  const earR = new THREE.Mesh(earGeo, neckMat);
  earR.position.set(0.12, 1.62, 0);
  bodyGroup.add(earL, earR);

  // Pick realistic human military headgear (helmet, field cap, knit beanie, or beret)
  const chosenHeadgear =
    headgearStyle ?? (isHeavy ? 'helmet' : isEnemy ? (['cap', 'beanie', 'helmet'][Math.floor(Math.random() * 3)] as 'cap' | 'beanie' | 'helmet') : 'helmet');

  let helmet: THREE.Mesh;
  if (chosenHeadgear === 'cap') {
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.132, 0.11, 8), uniformMat);
    capTop.position.set(0, 1.72, 0);
    const capVisor = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.022, 0.13), gearMat);
    capVisor.position.set(0, 1.685, 0.125);
    capVisor.rotation.x = 0.12;
    helmet = capTop;
    bodyGroup.add(capTop, capVisor);
  } else if (chosenHeadgear === 'beanie') {
    const beanie = new THREE.Mesh(new THREE.SphereGeometry(0.136, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), gearMat);
    beanie.scale.set(0.96, 1.02, 1.06);
    beanie.position.set(0, 1.67, 0);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.135, 0.055, 8), leatherMat);
    cuff.position.set(0, 1.69, 0);
    helmet = beanie;
    bodyGroup.add(beanie, cuff);
  } else if (chosenHeadgear === 'beret') {
    const beretMat = new THREE.MeshStandardMaterial({ color: visorColor || 0x8b2e26, roughness: 0.9, flatShading: false });
    const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.122, 0.08, 8), beretMat);
    beret.position.set(0.02, 1.73, 0);
    beret.rotation.z = -0.18;
    helmet = beret;
    bodyGroup.add(beret);
  } else {
    const helmetGeo = new THREE.SphereGeometry(0.15, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.56);
    helmetGeo.scale(0.98, 0.94, 1.1);
    helmet = new THREE.Mesh(helmetGeo, gearMat);
    helmet.position.set(0, 1.67, -0.005);
    helmet.rotation.x = -0.1;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.162, 0.048, 8), gearMat);
    brim.scale.set(0.98, 1, 1.1);
    brim.position.set(0, 1.68, -0.012);
    brim.rotation.x = -0.1;
    bodyGroup.add(helmet, brim);
    // Keep goggles pushed up on helmet forehead for friendly/heavy so human eyes stay visible!
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.036, 0.1), leatherMat);
    strap.position.set(0, 1.72, 0.065);
    const lensL = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.042, 0.03), lensMat);
    lensL.position.set(-0.046, 1.725, 0.14);
    const lensR = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.042, 0.03), lensMat);
    lensR.position.set(0.046, 1.725, 0.14);
    bodyGroup.add(strap, lensL, lensR);
  }
  const brim = helmet;

  // --- Detailed Low-Poly Tactical Rifle held across torso (+Z forward) ---
  const gunGroup = new THREE.Group();
  gunGroup.position.set(0.17, 1.19, 0.34);

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.1, 0.42), metalMat);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.09, 0.24), leatherMat);
  stock.position.set(0, -0.02, -0.28);
  const handguard = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.22, 6), gearMat);
  handguard.rotation.x = Math.PI / 2;
  handguard.position.set(0, 0.005, 0.26);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6), metalMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.015, 0.42);
  const silencer3p = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 7), leatherMat);
  silencer3p.rotation.x = Math.PI / 2;
  silencer3p.position.set(0, 0.015, 0.62);
  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.2, 7), leatherMat);
  scope.rotation.x = Math.PI / 2;
  scope.position.set(0, 0.088, 0.04);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.17, 0.068), metalMat);
  mag.position.set(0, -0.1, 0.11);
  mag.rotation.x = 0.2;

  const muzzleFlash = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.085, 0),
    new THREE.MeshBasicMaterial({ color: 0xffe4a8, transparent: true, opacity: 0.72 }),
  );
  muzzleFlash.position.set(0, 0.015, 0.76);
  muzzleFlash.visible = false;

  gunGroup.add(receiver, stock, handguard, barrel, silencer3p, scope, mag, muzzleFlash);
  bodyGroup.add(gunGroup);

  // Hit detection metadata (keeps headshots, body shots, limb hits accurate)
  const hitMeshes = [torso, vest, pelvis, leftLeg, rightLeg, head, helmet, brim];
  torso.userData.hitPart = 'body';
  vest.userData.hitPart = 'body';
  pelvis.userData.hitPart = 'body';
  leftLeg.userData.hitPart = 'limb';
  rightLeg.userData.hitPart = 'limb';
  head.userData.hitPart = 'head';
  helmet.userData.hitPart = 'head';
  brim.userData.hitPart = 'head';

  return {
    group,
    bodyGroup,
    head,
    leftLeg,
    rightLeg,
    gunGroup,
    muzzleFlash,
    hitMeshes,
    walkPhase: Math.random() * Math.PI * 2,
    flashTimer: 0,
    dieProgress: 0,
  };
}

export interface ViewModelRig {
  root: THREE.Group;
  weapons: Record<WeaponId, THREE.Group>;
  muzzleFlash: THREE.Mesh;
  muzzlePos: Record<WeaponId, THREE.Vector3>;
  applyGunSkin: (bodyHex: number, trimHex: number, stockHex: number) => void;
}

/**
 * Builds 4 distinct composite low-poly first-person weapon viewmodels
 * inspired by classic Call of Duty / N64-PS2 tactical shooters.
 */
export function buildViewModels(jitterUniform: { value: number }): ViewModelRig {
  const root = new THREE.Group();

  const gunMetal = new THREE.MeshStandardMaterial({
    color: 0x262a2c,
    roughness: 0.42,
    metalness: 0.72,
    flatShading: true,
  });
  const parkerized = new THREE.MeshStandardMaterial({
    color: 0x3b4042,
    roughness: 0.52,
    metalness: 0.55,
    flatShading: true,
  });
  const wood = new THREE.MeshStandardMaterial({
    color: 0x5c422c,
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });
  const olivePoly = new THREE.MeshStandardMaterial({
    color: 0x3c4338,
    roughness: 0.78,
    metalness: 0.08,
    flatShading: true,
  });
  const glove = new THREE.MeshStandardMaterial({
    color: 0x2e2d29,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });
  const sightGlow = new THREE.MeshBasicMaterial({ color: 0xa3d49a });

  [gunMetal, parkerized, wood, olivePoly, glove].forEach((m) =>
    applyPs1VertexSnap(m, jitterUniform),
  );

  // --- M4A1-SD Carbine (with Optical Scope & Silencer) ---
  const m4 = new THREE.Group();
  const m4Rec = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.095, 0.36), gunMetal);
  const m4Rail = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.024, 0.26), parkerized);
  m4Rail.position.set(0, 0.056, -0.02);
  const m4Hand = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.062, 0.22), olivePoly);
  m4Hand.position.set(0, 0.005, -0.27);
  const m4Barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 7), gunMetal);
  m4Barrel.rotation.x = Math.PI / 2;
  m4Barrel.position.set(0, 0.015, -0.42);
  // Silencer / Suppressor with baffled rings
  const m4Silencer = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.26, 8), parkerized);
  m4Silencer.rotation.x = Math.PI / 2;
  m4Silencer.position.set(0, 0.015, -0.6);
  const m4SilCap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.027, 0.03, 8), gunMetal);
  m4SilCap.rotation.x = Math.PI / 2;
  m4SilCap.position.set(0, 0.015, -0.74);
  const m4SilRing = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.028, 8), gunMetal);
  m4SilRing.rotation.x = Math.PI / 2;
  m4SilRing.position.set(0, 0.015, -0.49);
  // Compact Tactical Holographic / Red Dot Sight (open shroud + clear glass + glowing red dot)
  const holoBase = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.016, 0.095), gunMetal);
  holoBase.position.set(0, 0.072, -0.02);
  const holoTop = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.008, 0.07), parkerized);
  holoTop.position.set(0, 0.126, -0.02);
  const holoLeft = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.052, 0.07), parkerized);
  holoLeft.position.set(-0.02, 0.1, -0.02);
  const holoRight = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.052, 0.07), parkerized);
  holoRight.position.set(0.02, 0.1, -0.02);
  const holoGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.036, 0.042),
    new THREE.MeshBasicMaterial({
      color: 0x90d0b8,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
    }),
  );
  holoGlass.position.set(0, 0.1, -0.045);
  const holoRedDot = new THREE.Mesh(
    new THREE.CircleGeometry(0.0038, 8),
    new THREE.MeshBasicMaterial({ color: 0xff3028 }),
  );
  holoRedDot.position.set(0, 0.1, -0.043);
  const m4Mag = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.14, 0.065), parkerized);
  m4Mag.position.set(0, -0.09, -0.1);
  m4Mag.rotation.x = -0.18;
  const m4Stock = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.09, 0.24), olivePoly);
  m4Stock.position.set(0, -0.01, 0.26);
  const m4HandL = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.058, 0.14), glove);
  m4HandL.position.set(-0.025, -0.045, -0.24);
  m4.add(
    m4Rec,
    m4Rail,
    m4Hand,
    m4Barrel,
    m4Silencer,
    m4SilCap,
    m4SilRing,
    holoBase,
    holoTop,
    holoLeft,
    holoRight,
    holoGlass,
    holoRedDot,
    m4Mag,
    m4Stock,
    m4HandL,
  );

  // --- M870 Trench Shotgun ---
  const shotgun = new THREE.Group();
  const sgRec = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.095, 0.34), parkerized);
  const sgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.48, 7), gunMetal);
  sgBarrel.rotation.x = Math.PI / 2;
  sgBarrel.position.set(0, 0.03, -0.36);
  const sgTube = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.42, 6), parkerized);
  sgTube.rotation.x = Math.PI / 2;
  sgTube.position.set(0, -0.015, -0.34);
  const sgPump = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.056, 0.18), wood);
  sgPump.position.set(0, -0.022, -0.29);
  const sgStock = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.11, 0.28), wood);
  sgStock.position.set(0, -0.03, 0.26);
  sgStock.rotation.x = 0.16;
  const sgBead = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.014, 0.01), sightGlow);
  sgBead.position.set(0, 0.055, -0.58);
  const sgHand = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.058, 0.12), glove);
  sgHand.position.set(-0.02, -0.055, -0.28);
  shotgun.add(sgRec, sgBarrel, sgTube, sgPump, sgStock, sgBead, sgHand);

  // --- MP5K SMG ---
  const mp5 = new THREE.Group();
  const mpRec = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.088, 0.3), gunMetal);
  const mpBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 6), parkerized);
  mpBarrel.rotation.x = Math.PI / 2;
  mpBarrel.position.set(0, 0.012, -0.22);
  const mpMag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.05), parkerized);
  mpMag.position.set(0, -0.1, -0.09);
  mpMag.rotation.x = -0.25;
  const mpForegrip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.095, 0.04), olivePoly);
  mpForegrip.position.set(0, -0.075, -0.18);
  const mpSight = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.034, 0.028), parkerized);
  mpSight.position.set(0, 0.058, -0.14);
  const mpDot = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.008), sightGlow);
  mpDot.position.set(0, 0.068, -0.14);
  const mpHand = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.056, 0.11), glove);
  mpHand.position.set(-0.02, -0.08, -0.18);
  mp5.add(mpRec, mpBarrel, mpMag, mpForegrip, mpSight, mpDot, mpHand);

  // --- M1911-SD Silenced Pistol (8 Rounds) ---
  const pistol = new THREE.Group();
  const pSlide = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.048, 0.24), parkerized);
  pSlide.position.set(0, 0.025, -0.06);
  const pFrame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.032, 0.19), gunMetal);
  pFrame.position.set(0, -0.006, -0.04);
  const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.115, 0.056), wood);
  pGrip.position.set(0, -0.065, 0.028);
  pGrip.rotation.x = 0.22;
  const pHammer = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.026, 0.022), gunMetal);
  pHammer.position.set(0, 0.042, 0.06);
  pHammer.rotation.x = -0.45;
  const pRearSight = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.016, 0.018), gunMetal);
  pRearSight.position.set(0, 0.054, 0.03);
  const pSight = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.014, 0.01), sightGlow);
  pSight.position.set(0, 0.054, -0.165);
  // Sleek cylindrical pistol suppressor/silencer
  const pSilencer = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), gunMetal);
  pSilencer.rotation.x = Math.PI / 2;
  pSilencer.position.set(0, 0.024, -0.285);
  const pSilCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.025, 8), parkerized);
  pSilCollar.rotation.x = Math.PI / 2;
  pSilCollar.position.set(0, 0.024, -0.19);
  pistol.add(pSlide, pFrame, pGrip, pHammer, pRearSight, pSight, pSilencer, pSilCollar);

  const weapons: Record<WeaponId, THREE.Group> = { m4, shotgun, mp5, pistol };
  Object.values(weapons).forEach((w) => {
    w.visible = false;
    root.add(w);
  });
  m4.visible = true;

  // Shared muzzle flash star (smaller & subtler for suppressed weapons)
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffdf99,
    transparent: true,
    opacity: 0.78,
  });
  const muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), flashMat);
  muzzleFlash.visible = false;
  root.add(muzzleFlash);

  const muzzlePos: Record<WeaponId, THREE.Vector3> = {
    m4: new THREE.Vector3(0, 0.015, -0.77),
    shotgun: new THREE.Vector3(0, 0.03, -0.64),
    mp5: new THREE.Vector3(0, 0.02, -0.34),
    pistol: new THREE.Vector3(0, 0.024, -0.41),
  };

  const applyGunSkin = (bodyHex: number, trimHex: number, stockHex: number) => {
    gunMetal.color.setHex(bodyHex);
    parkerized.color.setHex(trimHex);
    olivePoly.color.setHex(stockHex);
  };

  return { root, weapons, muzzleFlash, muzzlePos, applyGunSkin };
}

/**
 * Builds a low-poly objective prop customized for the mission objective type.
 */
export function buildObjectiveProp(
  theme: 'trench' | 'town' | 'bunker',
  jitterUniform: { value: number },
  objType: MissionObjectiveType = 'secure',
): { group: THREE.Group; lightMesh: THREE.Mesh; pointLight: THREE.PointLight } {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: theme === 'bunker' ? 0x3b4240 : 0x454a3f,
    roughness: 0.72,
    metalness: 0.35,
    flatShading: true,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x262b2d,
    roughness: 0.45,
    metalness: 0.65,
    flatShading: true,
  });
  applyPs1VertexSnap(baseMat, jitterUniform);
  applyPs1VertexSnap(metalMat, jitterUniform);

  if (objType === 'clear_base' || objType === 'demolition') {
    // Explosive enemy base fuel barrels + ammo crate + armed C4 pack
    const drumMat = new THREE.MeshStandardMaterial({
      color: 0x8f2d24,
      roughness: 0.68,
      metalness: 0.28,
      flatShading: true,
    });
    const crateMat = new THREE.MeshStandardMaterial({
      color: 0x5c5338,
      roughness: 0.85,
      metalness: 0.12,
      flatShading: true,
    });
    applyPs1VertexSnap(drumMat, jitterUniform);
    applyPs1VertexSnap(crateMat, jitterUniform);

    const drum1 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.05, 8), drumMat);
    drum1.position.set(-0.34, 0.525, 0.1);
    const drum2 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.05, 8), drumMat);
    drum2.position.set(0.32, 0.525, -0.18);
    const ammoCrate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.62, 0.58), crateMat);
    ammoCrate.position.set(0.05, 0.31, 0.42);
    const c4Pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.24), metalMat);
    c4Pack.position.set(0.05, 0.7, 0.42);

    const lightMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f });
    const lightMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.12), lightMat);
    lightMesh.position.set(0.05, 0.82, 0.48);

    const beaconCap = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), lightMat);
    beaconCap.position.set(0, 1.75, 0);
    beaconCap.name = 'beaconCap';

    const pointLight = new THREE.PointLight(0xff4230, 3.0, 10, 1.5);
    pointLight.position.set(0, 1.4, 0.5);

    group.add(drum1, drum2, ammoCrate, c4Pack, lightMesh, beaconCap, pointLight);
    return { group, lightMesh, pointLight };
  }

  if (objType === 'hack') {
    // Cyan cybersecurity server terminal & dual monitor rig
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.55, 0.55), metalMat);
    rack.position.y = 0.775;
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.75), baseMat);
    desk.position.set(0, 0.92, 0.35);
    const dishPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.15, 6), metalMat);
    dishPole.position.set(0.32, 2.05, -0.1);

    const lightMat = new THREE.MeshBasicMaterial({ color: 0x4cd4e8 });
    const lightMesh = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.46, 0.08), lightMat);
    lightMesh.position.set(0, 1.32, 0.3);

    const beaconCap = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), lightMat);
    beaconCap.position.set(0.32, 2.75, -0.1);
    beaconCap.name = 'beaconCap';

    const pointLight = new THREE.PointLight(0x4cd4e8, 3.0, 10, 1.5);
    pointLight.position.set(0, 1.65, 0.65);

    group.add(rack, desk, dishPole, lightMesh, beaconCap, pointLight);
    return { group, lightMesh, pointLight };
  }

  if (objType === 'intel') {
    // Encrypted hardcase resting on tactical field table
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.78, 0.7), baseMat);
    table.position.y = 0.39;
    const hardcase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.46), metalMat);
    hardcase.position.set(0, 0.9, 0);

    const lightMat = new THREE.MeshBasicMaterial({ color: 0xf2b84b });
    const lightMesh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.16), lightMat);
    lightMesh.position.set(0, 1.05, 0.08);

    const beaconCap = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), lightMat);
    beaconCap.position.set(0, 1.68, 0);
    beaconCap.name = 'beaconCap';

    const pointLight = new THREE.PointLight(0xf2b84b, 2.8, 9, 1.5);
    pointLight.position.set(0, 1.45, 0.35);

    group.add(table, hardcase, lightMesh, beaconCap, pointLight);
    return { group, lightMesh, pointLight };
  }

  if (objType === 'sabotage') {
    // Industrial power relay generator with copper coils
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.25, 0.8), baseMat);
    housing.position.y = 0.625;
    const coilMat = new THREE.MeshStandardMaterial({
      color: 0xa66238,
      roughness: 0.48,
      metalness: 0.7,
      flatShading: true,
    });
    applyPs1VertexSnap(coilMat, jitterUniform);
    const coilL = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.95, 7), coilMat);
    coilL.position.set(-0.32, 1.45, 0);
    const coilR = coilL.clone();
    coilR.position.x = 0.32;

    const lightMat = new THREE.MeshBasicMaterial({ color: 0xff8c2e });
    const lightMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.1), lightMat);
    lightMesh.position.set(0, 0.92, 0.43);

    const beaconCap = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), lightMat);
    beaconCap.position.set(0, 2.25, 0);
    beaconCap.name = 'beaconCap';

    const pointLight = new THREE.PointLight(0xff8c2e, 2.9, 10, 1.5);
    pointLight.position.set(0, 1.75, 0.5);

    group.add(housing, coilL, coilR, lightMesh, beaconCap, pointLight);
    return { group, lightMesh, pointLight };
  }

  // Default: 'secure' military field radio beacon
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.95, 0.65), baseMat);
  stand.position.y = 0.475;
  const consoleTop = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.45, 0.5), baseMat);
  consoleTop.position.set(0, 1.15, 0);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 1.6, 5), baseMat);
  antenna.position.set(0.28, 2.0, 0);

  const lightMat = new THREE.MeshBasicMaterial({ color: 0xe69f38 });
  const lightMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.1), lightMat);
  lightMesh.position.set(0, 1.28, 0.27);

  const beaconCap = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), lightMat);
  beaconCap.position.set(0.28, 2.85, 0);
  beaconCap.name = 'beaconCap';

  const pointLight = new THREE.PointLight(0xe69f38, 2.6, 9, 1.6);
  pointLight.position.set(0, 1.8, 0.4);

  group.add(stand, consoleTop, antenna, lightMesh, beaconCap, pointLight);
  return { group, lightMesh, pointLight };
}

/**
 * Builds an atmospheric streetlamp / bunker emergency cage lamp.
 */
export function buildLampProp(
  theme: 'trench' | 'town' | 'bunker',
  colorHex: string,
  jitterUniform: { value: number },
): { group: THREE.Group; light: THREE.PointLight; bulb: THREE.Mesh } {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x26292a,
    roughness: 0.65,
    metalness: 0.65,
    flatShading: true,
  });
  applyPs1VertexSnap(poleMat, jitterUniform);

  const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex) });
  let bulb: THREE.Mesh;
  let lightY = 3.8;

  if (theme === 'bunker') {
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.26), poleMat);
    mount.position.y = 4.9;
    bulb = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.14), bulbMat);
    bulb.position.y = 4.78;
    group.add(mount, bulb);
    lightY = 4.5;
  } else {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.1, 5), poleMat);
    pole.position.y = 2.05;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.08), poleMat);
    arm.position.set(0.28, 4.05, 0);
    bulb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.18), bulbMat);
    bulb.position.set(0.52, 3.92, 0);
    group.add(pole, arm, bulb);
    lightY = 3.6;
  }

  const light = new THREE.PointLight(new THREE.Color(colorHex), theme === 'bunker' ? 4.2 : 3.4, 15, 1.5);
  light.position.set(theme === 'bunker' ? 0 : 0.5, lightY, 0);
  group.add(light);

  return { group, light, bulb };
}

/**
 * Builds a dead twisted tree or structural concrete column depending on theme.
 */
export function buildPillarOrTree(
  theme: 'trench' | 'town' | 'bunker',
  jitterUniform: { value: number },
): THREE.Group {
  const group = new THREE.Group();
  if (theme === 'bunker') {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x3b423f,
      roughness: 0.85,
      metalness: 0.15,
      flatShading: true,
    });
    applyPs1VertexSnap(mat, jitterUniform);
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.95, 5.2, 0.95), mat);
    col.position.y = 2.6;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.4, 1.25), mat);
    base.position.y = 0.2;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.35, 1.2), mat);
    cap.position.y = 5.02;
    group.add(col, base, cap);
  } else {
    const bark = new THREE.MeshStandardMaterial({
      color: theme === 'trench' ? 0x352e26 : 0x3a3733,
      roughness: 0.96,
      metalness: 0.0,
      flatShading: true,
    });
    applyPs1VertexSnap(bark, jitterUniform);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 4.4, 5), bark);
    trunk.position.y = 2.2;
    trunk.rotation.z = (Math.random() - 0.5) * 0.12;
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 1.9, 4), bark);
    b1.position.set(0.45, 3.3, 0.1);
    b1.rotation.z = -0.85;
    const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 1.5, 4), bark);
    b2.position.set(-0.38, 3.7, -0.15);
    b2.rotation.z = 0.72;
    b2.rotation.x = 0.25;
    group.add(trunk, b1, b2);
  }
  return group;
}

/**
 * Generates an iconic stark white quilted diamond-padded cell wall texture
 * for Secret Room 2877.
 */
export function createPaddedWallTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#eceef0';
  ctx.fillRect(0, 0, 64, 64);

  // Soft diamond cushion shading
  ctx.strokeStyle = '#c5c9cd';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(64, 64);
  ctx.moveTo(64, 0);
  ctx.lineTo(0, 64);
  ctx.moveTo(32, 0);
  ctx.lineTo(64, 32);
  ctx.lineTo(32, 64);
  ctx.lineTo(0, 32);
  ctx.closePath();
  ctx.stroke();

  // Subtle top cushion highlight & faint stain scuffs
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillRect(28, 12, 8, 6);
  ctx.fillRect(12, 28, 8, 6);
  ctx.fillStyle = 'rgba(180,175,168,0.16)';
  ctx.fillRect(10, 44, 14, 10);

  // Tuft buttons at intersections
  ctx.fillStyle = '#9aa0a6';
  [
    [0, 0],
    [32, 0],
    [0, 32],
    [32, 32],
    [64, 32],
    [32, 64],
  ].forEach(([bx, by]) => {
    ctx.beginPath();
    ctx.arc(bx, by, 2.5, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Builds the seated crying man tucked in the corner of the white padded cell (Room 2877).
 */
export function buildCryingManModel(jitterUniform: { value: number }): {
  group: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
} {
  const group = new THREE.Group();
  const clothMat = new THREE.MeshStandardMaterial({
    color: 0xd0d4d8,
    roughness: 0.94,
    metalness: 0.0,
    flatShading: false,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x9aa2a8,
    roughness: 0.92,
    metalness: 0.0,
    flatShading: false,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x2e2620,
    roughness: 0.95,
    flatShading: false,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: createFaceTexture(false, true),
    roughness: 0.85,
    flatShading: false,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xc2b5aa,
    roughness: 0.88,
    flatShading: false,
  });
  [clothMat, pantsMat, hairMat, faceMat, skinMat].forEach((m) =>
    applyPs1VertexSnap(m, jitterUniform),
  );

  // Seated pelvis & bent legs tucked tightly up against chest
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.34), pantsMat);
  seat.position.set(0, 0.09, 0);
  group.add(seat);

  [-0.12, 0.12].forEach((sx) => {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.42, 6), pantsMat);
    thigh.position.set(sx, 0.28, 0.16);
    thigh.rotation.x = 0.72;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.4, 6), pantsMat);
    shin.position.set(sx, 0.21, 0.31);
    shin.rotation.x = -0.18;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.065, 0.18), skinMat);
    foot.position.set(sx, 0.04, 0.37);
    group.add(thigh, shin, foot);
  });

  // Hunched rocking torso
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.22, -0.02);
  torsoGroup.rotation.x = 0.42;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.19, 0.48, 7), clothMat);
  torso.position.set(0, 0.22, 0);
  torsoGroup.add(torso);

  // Arms wrapping around knees
  [-0.2, 0.2].forEach((sx) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.42, 6), clothMat);
    arm.position.set(sx, 0.26, 0.22);
    arm.rotation.x = 0.95;
    arm.rotation.z = sx > 0 ? 0.35 : -0.35;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.065, 0.08), skinMat);
    hand.position.set(sx * 0.42, 0.24, 0.38);
    torsoGroup.add(arm, hand);
  });

  // Bowed head with tear-streaked face
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.5, 0.04);
  headGroup.rotation.x = 0.52;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.095, 0.24, 8), faceMat);
  head.rotation.y = Math.PI;
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.125, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  hair.position.set(0, 0.03, -0.01);
  headGroup.add(head, hair);
  torsoGroup.add(headGroup);

  group.add(torsoGroup);
  return { group, torsoGroup, headGroup };
}

export interface HelicopterRig {
  group: THREE.Group;
  mainRotor: THREE.Group;
  tailRotor: THREE.Group;
  muzzleFlash: THREE.Mesh;
  beaconMat: THREE.MeshBasicMaterial;
  hpBarFill: THREE.Mesh;
  hitMeshes: THREE.Object3D[];
  flashTimer: number;
  smokeTimer: number;
}

/**
 * Builds a chunky PS1/N64-era attack gunship helicopter with spinning main/tail rotors,
 * twin missile pods, chin machine gun turret, and floating health bar.
 * Faces +Z forward.
 */
export function buildHelicopterModel(jitterUniform: { value: number }): HelicopterRig {
  const group = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x3b443c,
    roughness: 0.72,
    metalness: 0.35,
    flatShading: true,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x222625,
    roughness: 0.58,
    metalness: 0.62,
    flatShading: true,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x5c4230,
    roughness: 0.78,
    metalness: 0.15,
    flatShading: true,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x2c424d,
    roughness: 0.18,
    metalness: 0.85,
    flatShading: true,
  });
  const tipRedMat = new THREE.MeshBasicMaterial({ color: 0xd94b3d });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f });

  [hullMat, darkMat, accentMat, glassMat].forEach((m) => applyPs1VertexSnap(m, jitterUniform));

  // Main fuselage
  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.32, 4.4), hullMat);
  fuselage.position.set(0, 0, 0.1);

  // Sloped nose & cockpit canopy
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.82, 1.75), hullMat);
  nose.position.set(0, -0.22, 2.75);
  nose.rotation.x = 0.22;

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.74, 1.95), glassMat);
  canopy.position.set(0, 0.36, 1.85);
  canopy.rotation.x = 0.38;

  // Upper turbine housing
  const turbine = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.68, 2.3), darkMat);
  turbine.position.set(0, 0.92, -0.1);
  const exhaustL = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.7, 6), darkMat);
  exhaustL.rotation.x = Math.PI / 2;
  exhaustL.position.set(-0.78, 0.82, -0.95);
  const exhaustR = exhaustL.clone();
  exhaustR.position.x = 0.78;

  // Tail boom + fins
  const tailBoom = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.62, 4.4), hullMat);
  tailBoom.position.set(0, 0.25, -4.1);
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.7, 0.95), hullMat);
  tailFin.position.set(0, 0.95, -6.0);
  tailFin.rotation.x = -0.35;
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.12, 0.52), accentMat);
  hStab.position.set(0, 0.25, -5.2);

  // Stub wings & missile pods
  const wing = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.18, 1.15), accentMat);
  wing.position.set(0, 0.08, 0.35);

  const podL = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.55, 8), darkMat);
  podL.rotation.x = Math.PI / 2;
  podL.position.set(-2.05, -0.32, 0.5);
  const podR = podL.clone();
  podR.position.x = 2.05;

  const tipL = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 8), tipRedMat);
  tipL.rotation.x = Math.PI / 2;
  tipL.position.set(-2.05, -0.32, 1.3);
  const tipR = tipL.clone();
  tipR.position.x = 2.05;

  // Landing skids
  [-0.85, 0.85].forEach((sx) => {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 4.1), darkMat);
    skid.position.set(sx, -1.18, 0.4);
    const strutF = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.72, 0.12), darkMat);
    strutF.position.set(sx * 0.88, -0.82, 1.45);
    const strutB = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.72, 0.12), darkMat);
    strutB.position.set(sx * 0.88, -0.82, -0.55);
    group.add(skid, strutF, strutB);
  });

  // Chin machine gun turret
  const gunMount = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.44), darkMat);
  gunMount.position.set(0, -0.78, 2.7);
  const gunBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.45, 6), darkMat);
  gunBarrel.rotation.x = Math.PI / 2;
  gunBarrel.position.set(0, -0.82, 3.5);
  const muzzleFlash = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.38, 0),
    new THREE.MeshBasicMaterial({ color: 0xffde8a, transparent: true, opacity: 0.9 }),
  );
  muzzleFlash.position.set(0, -0.82, 4.35);
  muzzleFlash.visible = false;

  // Main spinning rotor
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.72, 7), darkMat);
  mast.position.set(0, 1.52, 0.15);
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.88, 0.15);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 8), darkMat);
  mainRotor.add(hub);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 5.2), darkMat);
    blade.position.set(0, 0, 2.65);
    const holder = new THREE.Group();
    holder.rotation.y = (i * Math.PI) / 2;
    holder.add(blade);
    mainRotor.add(holder);
  }

  // Tail rotor
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.22, 1.15, -6.15);
  const tBlade1 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.65, 0.16), darkMat);
  const tBlade2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 1.65), darkMat);
  tailRotor.add(tBlade1, tBlade2);

  // Blinking tail beacon
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 6), beaconMat);
  beacon.position.set(0, 1.85, -6.32);

  // Floating diegetic health bar
  const barBack = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 0.28),
    new THREE.MeshBasicMaterial({ color: 0x101414, side: THREE.DoubleSide }),
  );
  barBack.position.set(0, 2.85, 0.15);
  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(3.04, 0.18),
    new THREE.MeshBasicMaterial({ color: 0xd94e3f, side: THREE.DoubleSide }),
  );
  hpBarFill.position.set(0, 2.85, 0.16);
  hpBarFill.name = 'heliHpFill';

  group.add(
    fuselage,
    nose,
    canopy,
    turbine,
    exhaustL,
    exhaustR,
    tailBoom,
    tailFin,
    hStab,
    wing,
    podL,
    podR,
    tipL,
    tipR,
    gunMount,
    gunBarrel,
    muzzleFlash,
    mast,
    mainRotor,
    tailRotor,
    beacon,
    barBack,
    hpBarFill,
  );

  // Make the entire airframe shootable
  const hitMeshes: THREE.Object3D[] = [
    fuselage,
    nose,
    canopy,
    turbine,
    tailBoom,
    tailFin,
    wing,
    podL,
    podR,
  ];
  hitMeshes.forEach((m) => {
    m.userData.hitPart = 'heli';
  });

  return {
    group,
    mainRotor,
    tailRotor,
    muzzleFlash,
    beaconMat,
    hpBarFill,
    hitMeshes,
    flashTimer: 0,
    smokeTimer: 0,
  };
}

