import * as THREE from 'three';

export interface ProceduralTexturePack {
  readonly roadAlbedo: THREE.CanvasTexture;
  readonly roadBump: THREE.CanvasTexture;
  readonly sidewalkAlbedo: THREE.CanvasTexture;
  readonly roofTile: THREE.CanvasTexture;
  readonly metalRoof: THREE.CanvasTexture;
  readonly wallVariants: readonly THREE.CanvasTexture[];
  readonly woodPlank: THREE.CanvasTexture;
  readonly speedBump: THREE.CanvasTexture;
  readonly cardboard: THREE.CanvasTexture;
  readonly banners: readonly THREE.CanvasTexture[];
  readonly dustSprite: THREE.CanvasTexture;
  readonly laundryPatterns: readonly THREE.CanvasTexture[];
  dispose(): void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  return [canvas, ctx];
}

function toTexture(
  canvas: HTMLCanvasElement,
  options: { repeatX?: number; repeatY?: number; srgb?: boolean } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (options.repeatX !== undefined || options.repeatY !== undefined) {
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  tex.colorSpace = options.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createRoadTextures(): { albedo: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [cA, ctxA] = makeCanvas(size, size);
  const [cB, ctxB] = makeCanvas(size, size);

  // Warm sun-baked Indonesian gang paving-block / weathered asphalt base
  ctxA.fillStyle = '#4c4640';
  ctxA.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#383838';
  ctxB.fillRect(0, 0, size, size);

  const brickW = 64;
  const brickH = 32;
  const rows = size / brickH;
  const cols = size / brickW;
  const palette = ['#645c54', '#5c554d', '#6b635a', '#575049', '#70675c'];

  for (let r = 0; r < rows; r += 1) {
    const offset = (r % 2) * (brickW / 2);
    for (let col = -1; col <= cols; col += 1) {
      const x = col * brickW + offset;
      const y = r * brickH;
      const shade = palette[(r * 7 + col * 13 + 30) % palette.length] ?? '#605850';
      ctxA.fillStyle = shade;
      ctxA.fillRect(x + 2, y + 2, brickW - 4, brickH - 4);

      // Subtle golden grit
      ctxA.fillStyle = 'rgba(255, 224, 175, 0.06)';
      ctxA.fillRect(x + 3, y + 3, brickW - 6, 4);

      ctxB.fillStyle = '#b4b4b4';
      ctxB.fillRect(x + 2, y + 2, brickW - 4, brickH - 4);
    }
  }

  // Painted yellow dashed lane divider lines hinting the 3 runner lanes
  ctxA.fillStyle = 'rgba(245, 195, 58, 0.36)';
  for (let y = 16; y < size; y += 64) {
    ctxA.fillRect(size * 0.34 - 4, y, 8, 32);
    ctxA.fillRect(size * 0.66 - 4, y, 8, 32);
  }

  // Subtle asphalt oil / tire wear & dust speckles
  for (let i = 0; i < 650; i += 1) {
    const px = Math.random() * size;
    const py = Math.random() * size;
    const rad = 0.8 + Math.random() * 2.2;
    ctxA.fillStyle =
      Math.random() > 0.5 ? 'rgba(38, 33, 29, 0.14)' : 'rgba(235, 198, 138, 0.09)';
    ctxA.fillRect(px, py, rad, rad);
    ctxB.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.15)';
    ctxB.fillRect(px, py, rad, rad);
  }

  return {
    albedo: toTexture(cA, { repeatX: 1, repeatY: 3 }),
    bump: toTexture(cB, { repeatX: 1, repeatY: 3, srgb: false }),
  };
}

function createSidewalkTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#8b7e6d';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#62584c';
  ctx.lineWidth = 4;
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let x = 0; x <= 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  // Curb paint hints (classic Indonesian black-white)
  for (let i = 0; i < 4; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#e8e0cf' : '#2a2623';
    ctx.fillRect(0, i * 64, 22, 64);
  }
  return toTexture(c, { repeatX: 1, repeatY: 4 });
}

function createRoofTileTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#9d4329';
  ctx.fillRect(0, 0, 256, 256);
  const w = 32;
  const h = 32;
  for (let r = 0; r < 8; r += 1) {
    for (let col = 0; col < 8; col += 1) {
      const x = col * w;
      const y = r * h;
      const grd = ctx.createLinearGradient(x, y, x + w, y);
      grd.addColorStop(0, '#722c18');
      grd.addColorStop(0.5, r % 2 === 0 ? '#bd5634' : '#b14e2e');
      grd.addColorStop(1, '#682715');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.roundRect(x + 1, y + 1, w - 2, h - 2, [0, 0, 8, 8]);
      ctx.fill();
    }
  }
  return toTexture(c, { repeatX: 2, repeatY: 2 });
}

function createMetalRoofTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#75828e';
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    const grd = ctx.createLinearGradient(x, 0, x + 16, 0);
    grd.addColorStop(0, '#58646e');
    grd.addColorStop(0.5, '#99a4ad');
    grd.addColorStop(1, '#58646e');
    ctx.fillStyle = grd;
    ctx.fillRect(x, 0, 16, 256);
  }
  // Light rust streaks
  ctx.fillStyle = 'rgba(138, 72, 34, 0.25)';
  ctx.fillRect(42, 0, 18, 256);
  ctx.fillRect(184, 0, 12, 256);
  return toTexture(c, { repeatX: 2, repeatY: 1 });
}

function createWallTexture(baseHex: string, trimHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  // Stucco speckle
  for (let i = 0; i < 900; i += 1) {
    const px = Math.random() * 256;
    const py = Math.random() * 256;
    ctx.fillStyle =
      Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(px, py, 2, 2);
  }
  // Lower moisture / plinth band
  ctx.fillStyle = trimHex;
  ctx.fillRect(0, 206, 256, 50);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, 202, 256, 6);
  return toTexture(c);
}

function createWoodTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#8b572d';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? '#976033' : '#7f4f28';
    ctx.fillRect(0, y, 256, 30);
    ctx.fillStyle = '#4e2e14';
    ctx.fillRect(0, y + 30, 256, 2);
    for (let i = 0; i < 20; i += 1) {
      ctx.fillStyle = 'rgba(56, 30, 10, 0.14)';
      ctx.fillRect(Math.random() * 200, y + Math.random() * 26, 48, 2);
    }
  }
  return toTexture(c);
}

function createSpeedBumpTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#1f2226';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#f5b700';
  for (let x = -64; x < 320; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x + 8, 128);
    ctx.lineTo(x - 24, 128);
    ctx.closePath();
    ctx.fill();
  }
  return toTexture(c);
}

function createCardboardTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#c49663';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 500; i += 1) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(92,62,32,0.12)' : 'rgba(255,235,205,0.1)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 2);
  }
  // Packing tape strip
  ctx.fillStyle = '#d9be8d';
  ctx.fillRect(108, 0, 40, 256);
  ctx.fillRect(0, 112, 256, 30);
  // Subtle fragile mark
  ctx.fillStyle = '#8b2f24';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('COD!', 20, 74);
  ctx.fillRect(20, 82, 58, 4);
  return toTexture(c);
}

function createBannerTexture(
  bg: string,
  accent: string,
  title: string,
  subtitle: string,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 110, 512, 50);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(title, 256, 60);
  ctx.fillStyle = '#1b1d21';
  ctx.font = '800 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 256, 134);
  return toTexture(c);
}

function createLaundryTexture(bg: string, stripe: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = stripe;
  for (let y = 0; y < 128; y += 28) {
    ctx.fillRect(0, y, 128, 10);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  for (let x = 0; x < 128; x += 32) {
    ctx.fillRect(x, 0, 6, 128);
  }
  return toTexture(c);
}

function createDustSprite(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  const grd = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, 'rgba(255, 240, 200, 1)');
  grd.addColorStop(0.45, 'rgba(255, 206, 132, 0.55)');
  grd.addColorStop(1, 'rgba(255, 180, 90, 0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createProceduralTexturePack(): ProceduralTexturePack {
  const road = createRoadTextures();
  const sidewalkAlbedo = createSidewalkTexture();
  const roofTile = createRoofTileTexture();
  const metalRoof = createMetalRoofTexture();
  const woodPlank = createWoodTexture();
  const speedBump = createSpeedBumpTexture();
  const cardboard = createCardboardTexture();
  const dustSprite = createDustSprite();

  const wallVariants = [
    createWallTexture('#e5cfb0', '#8f7e68'),
    createWallTexture('#cde0cc', '#6f8772'),
    createWallTexture('#e3c1b2', '#8f6b5e'),
    createWallTexture('#d4d9df', '#727b86'),
    createWallTexture('#edd89d', '#9e8954'),
  ];

  const banners = [
    createBannerTexture('#c92a2a', '#f5c518', 'BAKSO MAS JOKO', 'URAT • PENTOL • MIE AYAM'),
    createBannerTexture('#1971c2', '#ffd43b', 'WARUNG BU SRI', 'GORENGAN ANGET 2.000'),
    createBannerTexture('#2b8a3e', '#fff3bf', 'WARKOP SENJA', 'KOPI HITAM • ES TEH • INDOMIE'),
    createBannerTexture('#d9480f', '#fff4e6', 'TAMBAL BAN', 'ISI ANGIN • TUBELESS 24 JAM'),
    createBannerTexture('#0b7285', '#ffec99', 'PULSA & KUOTA', 'TOKEN PLN • TOP UP GAME'),
    createBannerTexture('#7f3f98', '#ffd8a8', 'LAUNDRY KILAT', 'CUCI SETRIKA WANGI SEHARIAN'),
  ];

  const laundryPatterns = [
    createLaundryTexture('#e63946', '#f8edeb'),
    createLaundryTexture('#2b8a3e', '#f5b700'),
    createLaundryTexture('#1d6fb8', '#d8ecff'),
    createLaundryTexture('#f59f00', '#fff3bf'),
    createLaundryTexture('#c2255c', '#ffd6e7'),
  ];

  return {
    roadAlbedo: road.albedo,
    roadBump: road.bump,
    sidewalkAlbedo,
    roofTile,
    metalRoof,
    wallVariants,
    woodPlank,
    speedBump,
    cardboard,
    banners,
    dustSprite,
    laundryPatterns,
    dispose(): void {
      road.albedo.dispose();
      road.bump.dispose();
      sidewalkAlbedo.dispose();
      roofTile.dispose();
      metalRoof.dispose();
      woodPlank.dispose();
      speedBump.dispose();
      cardboard.dispose();
      dustSprite.dispose();
      wallVariants.forEach((t) => t.dispose());
      banners.forEach((t) => t.dispose());
      laundryPatterns.forEach((t) => t.dispose());
    },
  };
}
