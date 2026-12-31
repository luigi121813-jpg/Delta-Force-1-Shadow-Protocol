import * as THREE from 'three';
import { MapTheme } from './types';

function hash2D(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function makeCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function drawGrimeNoise(
  ctx: CanvasRenderingContext2D,
  s: number,
  base: [number, number, number],
  variance: number,
  seed: number,
  ditherStrength = 6,
) {
  const img = ctx.createImageData(s, s);
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const n = hash2D(x, y, seed) * 2 - 1;
      const coarse = hash2D(Math.floor(x / 4), Math.floor(y / 4), seed + 9) * 2 - 1;
      const streak = (hash2D(x, 0, seed + 22) - 0.5) * 0.45 * (y / s);
      const b = (bayer[(y % 4) * 4 + (x % 4)] / 16 - 0.5) * ditherStrength;
      const delta = n * variance * 0.6 + coarse * variance * 0.55 - streak * variance + b;
      const i = (y * s + x) * 4;
      img.data[i] = Math.max(0, Math.min(255, Math.round(base[0] + delta)));
      img.data[i + 1] = Math.max(0, Math.min(255, Math.round(base[1] + delta * 0.98)));
      img.data[i + 2] = Math.max(0, Math.min(255, Math.round(base[2] + delta * 0.94)));
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

export interface ThemeTextureSet {
  ground: THREE.CanvasTexture;
  wall: THREE.CanvasTexture;
  building: THREE.CanvasTexture;
  cover: THREE.CanvasTexture;
  crate: THREE.CanvasTexture;
  ceiling: THREE.CanvasTexture;
  metal: THREE.CanvasTexture;
  wire: THREE.CanvasTexture;
  skyDome: THREE.CanvasTexture;
  dispose: () => void;
}

export function createThemeTextures(theme: MapTheme): ThemeTextureSet {
  const s = 64; // Authentic PS1 64x64 texel feel

  let ground: THREE.CanvasTexture;
  let wall: THREE.CanvasTexture;
  let building: THREE.CanvasTexture;
  let cover: THREE.CanvasTexture;
  let crate: THREE.CanvasTexture;
  let ceiling: THREE.CanvasTexture;

  if (theme === 'trench') {
    ground = makeCanvasTexture(s, (ctx, n) => {
      drawGrimeNoise(ctx, n, [98, 90, 74], 24, 1, 6);
      // Duckboard tracks & mud puddles
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = `rgba(52, 46, 38, 0.3)`;
        ctx.fillRect(0, i * 11, n, 4);
      }
      ctx.fillStyle = 'rgba(116, 122, 114, 0.25)';
      ctx.fillRect(10, 18, 16, 12);
      ctx.fillRect(42, 44, 14, 10);
    }, 18, 18);

    wall = makeCanvasTexture(s, (ctx, n) => {
      drawGrimeNoise(ctx, n, [108, 98, 82], 22, 2, 6);
      // Horizontal timber revetment planks
      for (let y = 0; y < n; y += 8) {
        ctx.fillStyle = 'rgba(30, 24, 18, 0.65)';
        ctx.fillRect(0, y, n, 1);
        ctx.fillStyle = 'rgba(92, 82, 66, 0.3)';
        ctx.fillRect(0, y + 1, n, 2);
      }
      // Vertical support posts
      ctx.fillStyle = 'rgba(42, 34, 24, 0.85)';
      ctx.fillRect(6, 0, 5, n);
      ctx.fillRect(38, 0, 5, n);
      // Damp lower mud gradient
      const g = ctx.createLinearGradient(0, n * 0.6, 0, n);
      g.addColorStop(0, 'rgba(20,18,14,0)');
      g.addColorStop(1, 'rgba(20,18,14,0.65)');
      ctx.fillStyle = g;
      ctx.fillRect(0, n * 0.6, n, n * 0.4);
    }, 1, 1);

    building = wall;

    cover = makeCanvasTexture(s, (ctx, n) => {
      drawGrimeNoise(ctx, n, [104, 98, 80], 16, 3, 6);
      // Stacked sandbags
      for (let row = 0; row < 4; row++) {
        const y = row * 16;
        const offset = (row % 2) * 16;
        ctx.fillStyle = 'rgba(32, 28, 22, 0.6)';
        ctx.fillRect(0, y, n, 2);
        for (let x = -16; x < n + 16; x += 32) {
          ctx.fillRect(x + offset, y, 2, 16);
          ctx.fillStyle = 'rgba(130, 122, 100, 0.25)';
          ctx.fillRect(x + offset + 3, y + 3, 24, 6);
          ctx.fillStyle = 'rgba(32, 28, 22, 0.6)';
        }
      }
    }, 1, 1);

    crate = makeCanvasTexture(s, (ctx, n) => {
      drawGrimeNoise(ctx, n, [78, 74, 56], 18, 4, 6);
      ctx.strokeStyle = '#2d291e';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, n - 4, n - 4);
      ctx.beginPath();
      ctx.moveTo(4, 4);
      ctx.lineTo(n - 4, n - 4);
      ctx.stroke();
      ctx.fillStyle = 'rgba(190, 178, 120, 0.55)';
      ctx.fillRect(14, 24, 18, 4);
      ctx.fillRect(14, 32, 12, 3);
    }, 1, 1);

    ceiling = ground;
  } else if (theme === 'town') {
    ground = makeCanvasTexture(s, (ctx, n) => {
      drawGrimeNoise(ctx, n, [112, 115, 118], 18, 11, 6);
      // Cracked asphalt seams
      ctx.strokeStyle = 'rgba(48, 52, 54, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(18, 22);
      ctx.lineTo(14, 48);
      ctx.lineTo(24, 64);
      ctx.moveTo(44, 10);
      ctx.lineTo(52, 36);
      ctx.stroke();
      ctx.fillStyle = 'rgba(84, 92, 76, 0.32)';
      ctx.fillRect(10, 44, 8, 8);
    }, 20, 20);

    wall = makeCanvasTexture(s, (ctx, n) => {
      drawGrimeNoise(ctx, n, [126, 122, 116], 20, 12, 6);
      // Weathered brick & peeling plaster
      ctx.fillStyle = 'rgba(40, 34, 30, 0.5)';
      for (let y = 0; y < n; y += 8) {
        ctx.fillRect(0, y, n, 1);
        const off = (y / 8) % 2 === 0 ? 0 : 8;
        for (let x = off; x < n; x += 16) {
          ctx.fillRect(x, y, 1, 8);
        }
      }
      ctx.fillStyle = 'rgba(112, 110, 104, 0.45)';
      ctx.fillRect(0, 0, 26, 30);
    }, 1, 1);

    building = makeCanvasTexture(s, (ctx, n) => {
      drawGrimeNoise(ctx, n, [78, 78, 80], 18, 13, 7);
      // Grimy apartment facade with boarded dark windows
      const drawWin = (wx: number, wy: number) => {
        ctx.fillStyle = '#141718';
        ctx.fillRect(wx, wy, 18, 22);
        ctx.strokeStyle = '#383633';
        ctx.lineWidth = 2;
        ctx.strokeRect(wx, wy, 18, 22);
        // Wooden boards
        ctx.fillStyle = '#534332';
        ctx.fillRect(wx - 1, wy + 5, 20, 3);
        ctx.fillRect(wx - 1, wy + 14, 20, 3);
        // Grime drip
        ctx.fillStyle = 'rgba(20,22,22,0.4)';
        ctx.fillRect(wx + 2, wy + 22, 14, 8);
      };
      drawWin(8, 8);
      drawWin(38, 8);
      drawWin(8, 36);
      drawWin(38, 36);
    }, 1, 1);

    cover = makeCanvasTexture(s, (ctx, n) => {
      drawGrimeNoise(ctx, n, [90, 92, 90], 20, 14, 6);
      // Concrete road barrier with faded hazard stripe
      ctx.fillStyle = '#252726';
      ctx.fillRect(0, 0, n, 4);
      ctx.fillStyle = 'rgba(166, 128, 52, 0.55)';
      for (let x = 0; x < n; x += 12) {
        ctx.fillRect(x, 8, 6, 8);
      }
      ctx.fillStyle = 'rgba(24, 24, 24, 0.6)';
      ctx.fillRect(0, n - 10, n, 10);
    }, 1, 1);

    crate = makeCanvasTexture(s, (ctx, n) => {
      drawGrimeNoise(ctx, n, [88, 68, 50], 18, 15, 6);
      ctx.strokeStyle = '#302218';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, n - 4, n - 4);
      ctx.fillStyle = '#302218';
      ctx.fillRect(0, 30, n, 3);
    }, 1, 1);

    ceiling = ground;
  } else {
    // BUNKER (Brighter concrete overcast maintenance bays)
    ground = makeCanvasTexture(s, (ctx, n) => {
      drawGrimeNoise(ctx, n, [86, 92, 89], 16, 21, 6);
      // Concrete slab grid + subtle drain grate
      ctx.strokeStyle = 'rgba(34, 38, 38, 0.75)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, n - 2, n - 2);
      ctx.fillStyle = 'rgba(54, 58, 58, 0.5)';
      ctx.fillRect(20, 20, 24, 24);
      ctx.fillStyle = 'rgba(28, 32, 32, 0.7)';
      for (let y = 23; y < 42; y += 5) {
        ctx.fillRect(22, y, 20, 2);
      }
      // Subtle rust stain
      ctx.fillStyle = 'rgba(116, 62, 46, 0.32)';
      ctx.fillRect(4, 46, 16, 12);
    }, 22, 22);

    wall = makeCanvasTexture(s, (ctx, n) => {
      drawGrimeNoise(ctx, n, [102, 110, 105], 18, 22, 6);
      // Industrial concrete panel with rust bleed & dark dado line
      ctx.fillStyle = 'rgba(30, 34, 32, 0.85)';
      ctx.fillRect(0, 36, n, 4);
      ctx.fillStyle = 'rgba(42, 48, 44, 0.7)';
      ctx.fillRect(0, 40, n, 24);
      ctx.strokeStyle = 'rgba(20, 22, 22, 0.75)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, n - 2, n - 2);
      // Rust streaks from top bolts
      ctx.fillStyle = 'rgba(104, 50, 32, 0.5)';
      ctx.fillRect(8, 4, 3, 24);
      ctx.fillRect(52, 4, 3, 18);
      // Subtle weathered yellow hazard trim
      ctx.fillStyle = 'rgba(148, 120, 42, 0.45)';
      for (let x = 0; x < n; x += 8) {
        ctx.fillRect(x, 33, 4, 3);
      }
    }, 1, 1);

    building = wall;

    cover = makeCanvasTexture(s, (ctx, n) => {
      drawGrimeNoise(ctx, n, [54, 58, 56], 16, 23, 6);
      ctx.fillStyle = '#202422';
      ctx.fillRect(0, 0, n, 6);
      ctx.fillStyle = '#7a3524';
      ctx.fillRect(0, 6, n, 4);
      ctx.fillStyle = 'rgba(16,18,18,0.6)';
      for (let x = 4; x < n; x += 12) {
        ctx.fillRect(x, 18, 2, 40);
      }
    }, 1, 1);

    crate = makeCanvasTexture(s, (ctx, n) => {
      drawGrimeNoise(ctx, n, [62, 68, 62], 14, 24, 6);
      ctx.strokeStyle = '#1e2220';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, n - 4, n - 4);
      // Red medical/hazard cross stencil
      ctx.fillStyle = 'rgba(140, 42, 34, 0.72)';
      ctx.fillRect(28, 18, 8, 28);
      ctx.fillRect(18, 28, 28, 8);
    }, 1, 1);

    ceiling = makeCanvasTexture(s, (ctx, n) => {
      drawGrimeNoise(ctx, n, [34, 38, 36], 12, 25, 6);
      ctx.strokeStyle = '#141716';
      ctx.lineWidth = 3;
      ctx.strokeRect(1, 1, n - 2, n - 2);
      ctx.fillStyle = 'rgba(60, 66, 62, 0.5)';
      ctx.fillRect(0, 28, n, 6);
    }, 18, 18);
  }

  const metal = makeCanvasTexture(s, (ctx, n) => {
    drawGrimeNoise(ctx, n, [58, 60, 62], 18, 31, 6);
    ctx.fillStyle = 'rgba(102, 54, 34, 0.32)';
    ctx.fillRect(6, 12, 18, 10);
    ctx.fillRect(40, 38, 16, 12);
    ctx.strokeStyle = 'rgba(22, 24, 24, 0.7)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, n - 4, n - 4);
  }, 1, 1);

  const wire = makeCanvasTexture(s, (ctx, n) => {
    ctx.clearRect(0, 0, n, n);
    ctx.strokeStyle = '#2d3130';
    ctx.lineWidth = 2;
    for (let y = 10; y < n; y += 14) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= n; x += 8) {
        ctx.lineTo(x, y + Math.sin(x * 0.4 + y) * 3);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = '#4e524f';
    ctx.lineWidth = 2;
    for (let x = 8; x < n; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x - 4, 8);
      ctx.lineTo(x + 4, 20);
      ctx.moveTo(x + 4, 8);
      ctx.lineTo(x - 4, 20);
      ctx.stroke();
    }
  }, 1, 1);

  const skyDome = makeCanvasTexture(128, (ctx, n) => {
    const g = ctx.createLinearGradient(0, 0, 0, n);
    if (theme === 'trench') {
      g.addColorStop(0, '#5a6368');
      g.addColorStop(0.45, '#838d91');
      g.addColorStop(1, '#a5aeb0');
    } else if (theme === 'town') {
      g.addColorStop(0, '#6d7882');
      g.addColorStop(0.5, '#99a5ad');
      g.addColorStop(1, '#bcc6cc');
    } else {
      g.addColorStop(0, '#3a4240');
      g.addColorStop(1, '#586461');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, n, n);
    // Layered bright overcast cloud decks
    for (let i = 0; i < 64; i++) {
      const cx = hash2D(i, 1, 99) * n;
      const cy = hash2D(i, 2, 99) * n * 0.72;
      const rx = 14 + hash2D(i, 3, 99) * 34;
      const ry = 5 + hash2D(i, 4, 99) * 10;
      const bright = hash2D(i, 5, 99) > 0.38 ? 245 : 70;
      ctx.fillStyle = `rgba(${bright}, ${bright}, ${bright}, ${bright > 120 ? 0.14 : 0.08})`;
      ctx.fillRect(cx - rx / 2, cy - ry / 2, rx, ry);
    }
  }, 1, 1);

  return {
    ground,
    wall,
    building,
    cover,
    crate,
    ceiling,
    metal,
    wire,
    skyDome,
    dispose: () => {
      [ground, wall, building, cover, crate, ceiling, metal, wire, skyDome].forEach((t) =>
        t.dispose(),
      );
    },
  };
}

/**
 * Inject subtle PS1 vertex snapping into a standard material.
 * Shared uniform object lets the user switch PS1/PS1+/PS2/Native live.
 */
export function applyPs1VertexSnap(
  material: THREE.MeshStandardMaterial,
  jitterUniform: { value: number },
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPs1Jitter = jitterUniform;
    shader.vertexShader = 'uniform float uPs1Jitter;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `
      #include <project_vertex>
      if (uPs1Jitter > 0.001) {
        vec2 grid = mix(vec2(320.0, 240.0), vec2(120.0, 90.0), uPs1Jitter);
        vec4 snapped = gl_Position;
        snapped.xyz = gl_Position.xyz / gl_Position.w;
        snapped.xy = floor(grid * snapped.xy) / grid;
        snapped.xyz *= gl_Position.w;
        gl_Position = snapped;
      }
      `,
    );
  };
  material.customProgramCacheKey = () => `ps1-snap-${material.uuid.slice(0, 6)}`;
}
