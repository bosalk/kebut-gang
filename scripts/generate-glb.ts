import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

type GlbExportResult = {
  dogBase64: string;
  riderBase64: string;
  gerobakBase64: string;
  stats: Record<string, { animations: string[]; bones: string[]; bytes: number }>;
};

declare global {
  interface Window {
    __KEBUT_GLB_READY__?: boolean;
    __KEBUT_GLB_RESULT__?: GlbExportResult;
    __KEBUT_GLB_ERROR__?: string;
  }
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');
  return [c, ctx];
}

function canvasTex(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.needsUpdate = true;
  return t;
}

function makeFurTexture(baseHex: string, darkHex: string, lightHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const grd = ctx.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, darkHex);
  grd.addColorStop(0.55, baseHex);
  grd.addColorStop(1, lightHex);
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1800; i += 1) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const len = 4 + Math.random() * 8;
    ctx.strokeStyle =
      Math.random() > 0.45 ? 'rgba(255, 224, 170, 0.16)' : 'rgba(65, 35, 14, 0.18)';
    ctx.lineWidth = 1 + Math.random() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 3, y + len);
    ctx.stroke();
  }
  return canvasTex(c, 1, 1);
}

function makeFabricTexture(baseHex: string, stripeHex: string, accentHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = stripeHex;
  ctx.fillRect(0, 96, 256, 28);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 128, 256, 10);
  // Subtle cotton weave
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 0; y < 256; y += 4) ctx.fillRect(0, y, 256, 1);
  for (let x = 0; x < 256; x += 6) ctx.fillRect(x, 0, 1, 256);
  return canvasTex(c);
}

function makeDenimTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#2f4b73';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i += 1) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(15,24,38,0.16)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 5);
  }
  return canvasTex(c);
}

function makeSkinTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const grd = ctx.createRadialGradient(64, 52, 8, 64, 64, 72);
  grd.addColorStop(0, '#e3ad81');
  grd.addColorStop(1, '#c58a5e');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 128, 128);
  return canvasTex(c);
}

function makeWoodTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#8b572d';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? '#9c6436' : '#7f4d25';
    ctx.fillRect(0, y, 256, 30);
    ctx.fillStyle = '#4e2e14';
    ctx.fillRect(0, y + 30, 256, 2);
  }
  return canvasTex(c);
}

function makeBaksoSignTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = '#c92a2a';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#ffd43b';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = '#ffd43b';
  ctx.fillRect(0, 108, 512, 52);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 48px sans-serif';
  ctx.fillText('BAKSO MAS JOKO', 256, 58);
  ctx.fillStyle = '#1b1d21';
  ctx.font = '800 24px sans-serif';
  ctx.fillText('URAT • PENTOL • MIE AYAM', 256, 134);
  return canvasTex(c);
}

function quatTrack(
  boneName: string,
  times: number[],
  eulers: Array<[number, number, number]>,
): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'XYZ');
  for (const [rx, ry, rz] of eulers) {
    e.set(rx, ry, rz);
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
}

function posTrack(
  boneName: string,
  times: number[],
  positions: Array<[number, number, number]>,
): THREE.VectorKeyframeTrack {
  const values: number[] = [];
  for (const [x, y, z] of positions) values.push(x, y, z);
  return new THREE.VectorKeyframeTrack(`${boneName}.position`, times, values);
}

// =========================================================================
// 1. ANJING KAMPUNG RAKSASA (facing -Z, grounded at Y = 0, articulated rig)
// =========================================================================
function buildDogAsset(): { scene: THREE.Group; animations: THREE.AnimationClip[]; boneNames: string[] } {
  const scene = new THREE.Group();
  scene.name = 'DogRoot';

  const furBodyMat = new THREE.MeshStandardMaterial({
    map: makeFurTexture('#c9833a', '#7c4318', '#f0cf9e'),
    roughness: 0.82,
    metalness: 0.02,
  });
  const furBellyMat = new THREE.MeshStandardMaterial({
    map: makeFurTexture('#f0d2a8', '#d9aa73', '#fff0d8'),
    roughness: 0.88,
  });
  const furDarkMat = new THREE.MeshStandardMaterial({
    map: makeFurTexture('#6d3b18', '#42220d', '#925224'),
    roughness: 0.85,
  });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0x1a1716, roughness: 0.25, metalness: 0.15 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.2 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x181310, roughness: 0.12, metalness: 0.2 });
  const tongueMat = new THREE.MeshStandardMaterial({ color: 0xe66575, roughness: 0.45 });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0xd92626, roughness: 0.42, metalness: 0.12 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xffcf33, roughness: 0.24, metalness: 0.88 });
  const pawPadMat = new THREE.MeshStandardMaterial({ color: 0x3a2820, roughness: 0.9 });

  const makeJoint = (name: string, x: number, y: number, z: number, parent: THREE.Object3D): THREE.Group => {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };

  // Skeleton hierarchy (Group nodes animate seamlessly in GLTFExporter & Three.js AnimationMixer!)
  const hips = makeJoint('hips', 0, 0.86, 0.12, scene);
  const spine1 = makeJoint('spine1', 0, 0.04, -0.22, hips);
  // Rider back anchor bone ("spine2" matches game-config.json riderAnchorBones!)
  const spine2 = makeJoint('spine2', 0, 0.1, -0.28, spine1);
  const neck = makeJoint('neck', 0, 0.14, -0.34, spine2);
  const head = makeJoint('head', 0, 0.24, -0.24, neck);
  const jaw = makeJoint('jaw', 0, -0.1, -0.2, head);
  const earL = makeJoint('ear_L', -0.21, 0.2, -0.02, head);
  const earR = makeJoint('ear_R', 0.21, 0.2, -0.02, head);

  const tail1 = makeJoint('tail_1', 0, 0.16, 0.46, hips);
  const tail2 = makeJoint('tail_2', 0, 0.26, 0.22, tail1);

  const legFL = makeJoint('leg_FL', -0.25, -0.18, -0.22, spine2);
  const legFR = makeJoint('leg_FR', 0.25, -0.18, -0.22, spine2);
  const legBL = makeJoint('leg_BL', -0.26, -0.08, 0.26, hips);
  const legBR = makeJoint('leg_BR', 0.26, -0.08, 0.26, hips);

  // Rear haunch / pelvis
  const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.36, 10, 16), furBodyMat);
  pelvis.rotation.x = Math.PI / 2;
  pelvis.scale.set(1.06, 1, 0.96);
  pelvis.position.set(0, 0.02, 0.18);
  hips.add(pelvis);

  // Muscular chest & barrel torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 0.62, 12, 18), furBodyMat);
  torso.rotation.x = Math.PI / 2;
  torso.position.set(0, 0.02, -0.06);
  spine1.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), furBellyMat);
  belly.scale.set(0.92, 0.72, 1.55);
  belly.position.set(0, -0.14, -0.04);
  spine1.add(belly);

  // Dark saddle stripe (iconic anjing kampung marking)
  const stripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.68, 8, 12), furDarkMat);
  stripe.rotation.x = Math.PI / 2;
  stripe.scale.set(1.1, 1, 0.45);
  stripe.position.set(0, 0.32, -0.08);
  spine1.add(stripe);

  // Broad shoulders & deep chest
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.37, 16, 14), furBodyMat);
  chest.scale.set(1.04, 1.08, 1.15);
  chest.position.set(0, -0.04, -0.1);
  spine2.add(chest);

  const chestFluff = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), furBellyMat);
  chestFluff.scale.set(0.92, 1.05, 0.85);
  chestFluff.position.set(0, -0.08, -0.32);
  spine2.add(chestFluff);

  // Simple leather saddle pad on spine2 so rider looks intentionally seated!
  const saddlePad = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.1, 0.56),
    new THREE.MeshStandardMaterial({ color: 0x7a2b1c, roughness: 0.72 }),
  );
  saddlePad.position.set(0, 0.33, 0.08);
  spine2.add(saddlePad);

  // Neck + iconic red collar + golden bell tag
  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.28, 0.42, 14), furBodyMat);
  neckMesh.rotation.x = 0.45;
  neckMesh.position.set(0, 0.1, -0.08);
  neck.add(neckMesh);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.055, 10, 20), collarMat);
  collar.rotation.x = Math.PI / 2 + 0.42;
  collar.position.set(0, 0.04, -0.06);
  neck.add(collar);

  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), goldMat);
  bell.position.set(0, -0.09, -0.3);
  neck.add(bell);

  // Head & expressive snout facing -Z
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 16), furBodyMat);
  cranium.scale.set(1.06, 0.96, 1.04);
  head.add(cranium);

  const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.24, 10, 14), furDarkMat);
  snout.rotation.x = Math.PI / 2;
  snout.scale.set(1.02, 1, 0.85);
  snout.position.set(0, -0.03, -0.28);
  head.add(snout);

  const snoutTip = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), noseMat);
  snoutTip.scale.set(1.18, 0.88, 0.88);
  snoutTip.position.set(0, 0.02, -0.45);
  head.add(snoutTip);

  // Cheek fluff
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), furBellyMat);
    cheek.position.set(sx * 0.21, -0.06, -0.1);
    head.add(cheek);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), eyeWhiteMat);
    eye.position.set(sx * 0.14, 0.09, -0.21);
    head.add(eye);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), pupilMat);
    pupil.position.set(sx * 0.145, 0.095, -0.265);
    head.add(pupil);

    // Friendly eyebrow tuft
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.09, 6, 8), furBellyMat);
    brow.rotation.z = Math.PI / 2 - sx * 0.25;
    brow.position.set(sx * 0.14, 0.18, -0.22);
    head.add(brow);
  }

  // Happy panting jaw + floppy pink tongue
  const lowerJaw = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.16, 8, 10), furBellyMat);
  lowerJaw.rotation.x = Math.PI / 2;
  lowerJaw.position.set(0, -0.02, -0.08);
  jaw.add(lowerJaw);

  const tongue = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.14, 8, 10), tongueMat);
  tongue.rotation.x = Math.PI / 2 + 0.35;
  tongue.position.set(0.02, -0.02, -0.2);
  jaw.add(tongue);

  // Perky folded anjing kampung ears
  const earShape = (parent: THREE.Object3D, sx: number): void => {
    const baseEar = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.36, 10), furDarkMat);
    baseEar.position.set(0, 0.15, 0);
    baseEar.rotation.z = -sx * 0.3;
    baseEar.rotation.x = -0.18;
    baseEar.scale.set(0.95, 1, 0.48);
    parent.add(baseEar);
  };
  earShape(earL, -1);
  earShape(earR, 1);

  // Curly happy tail
  const t1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.34, 8, 10), furBodyMat);
  t1.rotation.x = 0.72;
  t1.position.set(0, 0.14, 0.11);
  tail1.add(t1);

  const t2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.3, 8, 10), furDarkMat);
  t2.rotation.x = -0.35;
  t2.position.set(0, 0.14, -0.04);
  tail2.add(t2);

  // 4 sculpted legs with paws grounded cleanly at Y = 0
  const buildLeg = (parent: THREE.Object3D, len: number, thick: number): void => {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(thick, len * 0.52, 10, 12), furBodyMat);
    thigh.position.set(0, -len * 0.28, 0);
    parent.add(thigh);

    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(thick * 0.72, len * 0.48, 10, 12), furBellyMat);
    lower.position.set(0, -len * 0.68, -0.02);
    parent.add(lower);

    const paw = new THREE.Mesh(new THREE.SphereGeometry(thick * 0.92, 12, 10), pawPadMat);
    paw.scale.set(1.05, 0.58, 1.38);
    paw.position.set(0, -len + thick * 0.45, -0.09);
    parent.add(paw);
  };
  buildLeg(legFL, 0.82, 0.115);
  buildLeg(legFR, 0.82, 0.115);
  buildLeg(legBL, 0.78, 0.13);
  buildLeg(legBR, 0.78, 0.13);

  // Animations!
  const idleClip = new THREE.AnimationClip('idle', 1.6, [
    posTrack('hips', [0, 0.4, 0.8, 1.2, 1.6], [
      [0, 0.86, 0.12], [0, 0.885, 0.12], [0, 0.86, 0.12], [0, 0.885, 0.12], [0, 0.86, 0.12],
    ]),
    quatTrack('spine1', [0, 0.8, 1.6], [
      [0, 0, 0], [-0.04, 0, 0], [0, 0, 0],
    ]),
    quatTrack('tail_1', [0, 0.4, 0.8, 1.2, 1.6], [
      [0, -0.35, 0], [0, 0.35, 0], [0, -0.35, 0], [0, 0.35, 0], [0, -0.35, 0],
    ]),
    quatTrack('head', [0, 0.8, 1.6], [
      [0.05, -0.08, 0.04], [-0.03, 0.1, -0.04], [0.05, -0.08, 0.04],
    ]),
    quatTrack('jaw', [0, 0.4, 0.8, 1.2, 1.6], [
      [0.14, 0, 0], [0.28, 0, 0], [0.14, 0, 0], [0.28, 0, 0], [0.14, 0, 0],
    ]),
  ]);

  const runClip = new THREE.AnimationClip('run', 0.56, [
    posTrack('hips', [0, 0.14, 0.28, 0.42, 0.56], [
      [0, 0.82, 0.12], [0, 1.02, 0.12], [0, 0.84, 0.12], [0, 0.99, 0.12], [0, 0.82, 0.12],
    ]),
    quatTrack('hips', [0, 0.14, 0.28, 0.42, 0.56], [
      [0.18, 0, 0], [-0.14, 0, 0], [-0.08, 0, 0], [0.12, 0, 0], [0.18, 0, 0],
    ]),
    quatTrack('spine1', [0, 0.14, 0.28, 0.42, 0.56], [
      [-0.14, 0, 0], [0.16, 0, 0], [0.08, 0, 0], [-0.12, 0, 0], [-0.14, 0, 0],
    ]),
    quatTrack('head', [0, 0.14, 0.28, 0.42, 0.56], [
      [-0.08, 0, 0], [0.08, 0, 0], [0.02, 0, 0], [-0.06, 0, 0], [-0.08, 0, 0],
    ]),
    quatTrack('ear_L', [0, 0.28, 0.56], [[-0.25, 0, 0.1], [-0.05, 0, 0.22], [-0.25, 0, 0.1]]),
    quatTrack('ear_R', [0, 0.28, 0.56], [[-0.25, 0, -0.1], [-0.05, 0, -0.22], [-0.25, 0, -0.1]]),
    quatTrack('tail_1', [0, 0.14, 0.28, 0.42, 0.56], [
      [0.35, -0.22, 0], [0.22, 0.22, 0], [0.42, -0.22, 0], [0.22, 0.22, 0], [0.35, -0.22, 0],
    ]),
    quatTrack('leg_FL', [0, 0.14, 0.28, 0.42, 0.56], [
      [0.75, 0, 0], [-0.65, 0, 0], [-0.82, 0, 0], [0.15, 0, 0], [0.75, 0, 0],
    ]),
    quatTrack('leg_FR', [0, 0.14, 0.28, 0.42, 0.56], [
      [0.62, 0, 0], [-0.72, 0, 0], [-0.75, 0, 0], [0.28, 0, 0], [0.62, 0, 0],
    ]),
    quatTrack('leg_BL', [0, 0.14, 0.28, 0.42, 0.56], [
      [-0.78, 0, 0], [0.65, 0, 0], [0.78, 0, 0], [-0.18, 0, 0], [-0.78, 0, 0],
    ]),
    quatTrack('leg_BR', [0, 0.14, 0.28, 0.42, 0.56], [
      [-0.68, 0, 0], [0.72, 0, 0], [0.7, 0, 0], [-0.26, 0, 0], [-0.68, 0, 0],
    ]),
    quatTrack('jaw', [0, 0.28, 0.56], [[0.24, 0, 0], [0.36, 0, 0], [0.24, 0, 0]]),
  ]);

  const jumpClip = new THREE.AnimationClip('jump', 0.6, [
    quatTrack('hips', [0, 0.6], [[-0.2, 0, 0], [-0.2, 0, 0]]),
    quatTrack('leg_FL', [0, 0.6], [[0.85, 0, 0], [0.85, 0, 0]]),
    quatTrack('leg_FR', [0, 0.6], [[0.78, 0, 0], [0.78, 0, 0]]),
    quatTrack('leg_BL', [0, 0.6], [[-0.95, 0, 0], [-0.95, 0, 0]]),
    quatTrack('leg_BR', [0, 0.6], [[-0.95, 0, 0], [-0.95, 0, 0]]),
    quatTrack('tail_1', [0, 0.6], [[0.55, 0, 0], [0.55, 0, 0]]),
    quatTrack('ear_L', [0, 0.6], [[-0.42, 0, 0.16], [-0.42, 0, 0.16]]),
    quatTrack('ear_R', [0, 0.6], [[-0.42, 0, -0.16], [-0.42, 0, -0.16]]),
  ]);

  const hitClip = new THREE.AnimationClip('hit', 0.5, [
    quatTrack('hips', [0, 0.15, 0.5], [[0, 0, 0], [-0.42, 0.25, 0.3], [-0.55, 0.32, 0.38]]),
    quatTrack('head', [0, 0.2, 0.5], [[0, 0, 0], [0.35, -0.45, -0.2], [0.22, -0.35, -0.15]]),
    quatTrack('leg_FL', [0, 0.5], [[0.4, 0, -0.4], [0.7, 0, -0.6]]),
    quatTrack('leg_FR', [0, 0.5], [[0.4, 0, 0.4], [0.7, 0, 0.6]]),
    quatTrack('leg_BL', [0, 0.5], [[-0.4, 0, -0.3], [-0.7, 0, -0.5]]),
    quatTrack('leg_BR', [0, 0.5], [[-0.4, 0, 0.3], [-0.7, 0, 0.5]]),
  ]);

  return {
    scene,
    animations: [idleClip, runClip, jumpClip, hitClip],
    boneNames: ['hips', 'spine1', 'spine2', 'neck', 'head', 'jaw', 'ear_L', 'ear_R', 'tail_1', 'leg_FL', 'leg_FR', 'leg_BL', 'leg_BR'],
  };
}

// =========================================================================
// 2. PEMUDA KOMPLEK HELM PROYEK KUNING (riding pose, facing -Z)
// =========================================================================
function buildRiderAsset(): { scene: THREE.Group; animations: THREE.AnimationClip[]; boneNames: string[] } {
  const scene = new THREE.Group();
  scene.name = 'RiderRoot';

  const skinMat = new THREE.MeshStandardMaterial({ map: makeSkinTexture(), roughness: 0.72 });
  const shirtMat = new THREE.MeshStandardMaterial({
    map: makeFabricTexture('#1f9d76', '#ffffff', '#f5b700'),
    roughness: 0.78,
  });
  const shortsMat = new THREE.MeshStandardMaterial({ map: makeDenimTexture(), roughness: 0.85 });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: 0xf7be00,
    roughness: 0.2,
    metalness: 0.14,
  });
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.8 });
  const sandalMat = new THREE.MeshStandardMaterial({ color: 0x1c7ed6, roughness: 0.68 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.15 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xe63928, roughness: 0.78, side: THREE.DoubleSide });

  const makeJoint = (name: string, x: number, y: number, z: number, parent: THREE.Object3D): THREE.Group => {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };

  // Seated riding posture with hips at base
  const hips = makeJoint('hips', 0, 0.42, 0.04, scene);
  const spine = makeJoint('spine', 0, 0.16, 0, hips);
  const head = makeJoint('head', 0, 0.56, -0.02, spine);
  const scarf = makeJoint('scarf', 0, 0.46, 0.14, spine);
  const armL = makeJoint('arm_L', -0.26, 0.42, -0.02, spine);
  const armR = makeJoint('arm_R', 0.26, 0.42, -0.02, spine);
  const legL = makeJoint('leg_L', -0.22, -0.02, 0.02, hips);
  const legR = makeJoint('leg_R', 0.22, -0.02, 0.02, hips);

  // Pelvis / denim shorts seat
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.34), shortsMat);
  hips.add(pelvis);

  // Torso (Indonesian casual green/yellow jersey jacket)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.26, 10, 14), shirtMat);
  torso.scale.set(1.12, 1, 0.85);
  torso.position.set(0, 0.22, 0);
  spine.add(torso);

  // Red fluttering neck scarf for speed readability!
  const scarfBand = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.045, 8, 16), scarfMat);
  scarfBand.rotation.x = Math.PI / 2;
  scarfBand.position.set(0, 0.46, -0.02);
  spine.add(scarfBand);

  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.55), scarfMat);
  scarfTail.position.set(0, -0.02, 0.28);
  scarf.add(scarfTail);

  // Head + comedic expressive face
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 14), skinMat);
  face.position.set(0, 0.14, 0);
  head.add(face);

  for (const sx of [-1, 1]) {
    const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), whiteMat);
    eyeW.position.set(sx * 0.075, 0.14, -0.17);
    head.add(eyeW);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), eyeMat);
    pupil.position.set(sx * 0.078, 0.142, -0.21);
    head.add(pupil);
  }
  // Happy grin
  const grin = new THREE.Mesh(
    new THREE.TorusGeometry(0.06, 0.016, 6, 12, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }),
  );
  grin.rotation.z = Math.PI;
  grin.position.set(0, 0.08, -0.185);
  head.add(grin);

  // ICONIC YELLOW CONSTRUCTION HARD HAT (Helm Proyek Kuning!)
  const helmetDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.238, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    helmetMat,
  );
  helmetDome.position.set(0, 0.2, 0);
  head.add(helmetDome);

  // Raised center ridge rib
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.44), helmetMat);
  ridge.position.set(0, 0.42, 0.01);
  head.add(ridge);

  // Classic hard-hat brim (wider in front -Z)
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.295, 0.035, 22), helmetMat);
  brim.scale.set(1.0, 1, 1.18);
  brim.position.set(0, 0.195, -0.04);
  head.add(brim);

  // Black chinstrap under jaw
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.012, 6, 16), strapMat);
  strap.rotation.y = Math.PI / 2;
  strap.position.set(0, 0.09, -0.01);
  head.add(strap);

  // Arms reaching forward to grip dog's neck / reins!
  const buildArm = (parent: THREE.Object3D): void => {
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.22, 8, 10), shirtMat);
    sleeve.rotation.x = Math.PI / 2 - 0.35;
    sleeve.position.set(0, -0.06, -0.14);
    parent.add(sleeve);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.22, 8, 10), skinMat);
    forearm.rotation.x = Math.PI / 2 - 0.15;
    forearm.position.set(0, -0.12, -0.34);
    parent.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), skinMat);
    hand.position.set(0, -0.13, -0.46);
    parent.add(hand);
  };
  buildArm(armL);
  buildArm(armR);

  // Straddling legs wearing denim shorts & blue sandal jepit!
  const buildLeg = (parent: THREE.Object3D, sx: number): void => {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.24, 8, 10), shortsMat);
    thigh.rotation.z = sx * 0.48;
    thigh.rotation.x = 0.52;
    thigh.position.set(sx * 0.1, -0.1, -0.12);
    parent.add(thigh);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.28, 8, 10), skinMat);
    shin.rotation.z = sx * 0.08;
    shin.position.set(sx * 0.2, -0.3, -0.18);
    parent.add(shin);

    const sandal = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.05, 0.24), sandalMat);
    sandal.position.set(sx * 0.21, -0.47, -0.22);
    parent.add(sandal);
  };
  buildLeg(legL, -1);
  buildLeg(legR, 1);

  // Animations!
  const idleClip = new THREE.AnimationClip('idle', 1.6, [
    quatTrack('spine', [0, 0.8, 1.6], [[0.08, 0, 0], [0.14, 0, 0], [0.08, 0, 0]]),
    quatTrack('head', [0, 0.8, 1.6], [[0, -0.08, 0], [0, 0.08, 0], [0, -0.08, 0]]),
    quatTrack('scarf', [0, 0.8, 1.6], [[-0.08, 0, 0], [0.12, 0, 0], [-0.08, 0, 0]]),
  ]);

  const runClip = new THREE.AnimationClip('run', 0.56, [
    posTrack('hips', [0, 0.14, 0.28, 0.42, 0.56], [
      [0, 0.42, 0.04], [0, 0.49, 0.04], [0, 0.41, 0.04], [0, 0.47, 0.04], [0, 0.42, 0.04],
    ]),
    quatTrack('spine', [0, 0.14, 0.28, 0.42, 0.56], [
      [0.34, 0, 0], [0.22, 0, 0], [0.36, 0, 0], [0.24, 0, 0], [0.34, 0, 0],
    ]),
    quatTrack('head', [0, 0.28, 0.56], [[-0.26, 0, 0], [-0.18, 0, 0], [-0.26, 0, 0]]),
    quatTrack('arm_L', [0, 0.28, 0.56], [[-0.12, 0, 0], [0.08, 0, 0], [-0.12, 0, 0]]),
    quatTrack('arm_R', [0, 0.28, 0.56], [[-0.12, 0, 0], [0.08, 0, 0], [-0.12, 0, 0]]),
    quatTrack('scarf', [0, 0.14, 0.28, 0.42, 0.56], [
      [-0.22, 0.1, 0.08], [0.25, -0.1, -0.06], [-0.18, 0.12, 0.08], [0.22, -0.08, -0.08], [-0.22, 0.1, 0.08],
    ]),
  ]);

  const jumpClip = new THREE.AnimationClip('jump', 0.6, [
    quatTrack('spine', [0, 0.6], [[-0.18, 0, 0], [-0.18, 0, 0]]),
    quatTrack('arm_L', [0, 0.6], [[1.15, 0, 0.35], [1.15, 0, 0.35]]),
    quatTrack('arm_R', [0, 0.6], [[1.15, 0, -0.35], [1.15, 0, -0.35]]),
    quatTrack('scarf', [0, 0.3, 0.6], [[-0.5, 0, 0], [-0.25, 0, 0], [-0.5, 0, 0]]),
  ]);

  const duckClip = new THREE.AnimationClip('duck', 0.5, [
    quatTrack('spine', [0, 0.5], [[0.92, 0, 0], [0.92, 0, 0]]),
    quatTrack('head', [0, 0.5], [[-0.55, 0, 0], [-0.55, 0, 0]]),
    quatTrack('scarf', [0, 0.25, 0.5], [[-0.1, 0, 0], [0.18, 0, 0], [-0.1, 0, 0]]),
  ]);

  const hitClip = new THREE.AnimationClip('hit', 0.5, [
    quatTrack('spine', [0, 0.2, 0.5], [[0, 0, 0], [-0.72, 0.3, 0.25], [-0.88, 0.35, 0.3]]),
    quatTrack('arm_L', [0, 0.5], [[1.3, 0, 0.8], [1.5, 0, 0.9]]),
    quatTrack('arm_R', [0, 0.5], [[1.3, 0, -0.8], [1.5, 0, -0.9]]),
  ]);

  return {
    scene,
    animations: [idleClip, runClip, jumpClip, duckClip, hitClip],
    boneNames: ['hips', 'spine', 'head', 'scarf', 'arm_L', 'arm_R', 'leg_L', 'leg_R'],
  };
}

// =========================================================================
// 3. GEROBAK BAKSO MAS JOKO (optional .glb with sign, glass case, dandang)
// =========================================================================
function buildGerobakAsset(): { scene: THREE.Group; animations: THREE.AnimationClip[]; boneNames: string[] } {
  const scene = new THREE.Group();
  scene.name = 'GerobakRoot';

  const woodMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture(), roughness: 0.78 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xc2ccd4, roughness: 0.28, metalness: 0.82 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xdff6ff,
    transparent: true,
    opacity: 0.44,
    roughness: 0.08,
    metalness: 0.25,
  });
  const awningMat = new THREE.MeshStandardMaterial({ color: 0x1c6eb8, roughness: 0.72 });
  const signMat = new THREE.MeshStandardMaterial({
    map: makeBaksoSignTexture(),
    side: THREE.DoubleSide,
    roughness: 0.62,
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x202328, roughness: 0.86 });

  // Cabinet base
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.92, 2.5), woodMat);
  base.position.set(0, 0.78, 0);
  scene.add(base);

  // Side spoked wheels
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const sx of [-0.82, 0.82]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(sx, 0.42, 0.3);
    scene.add(w);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.15, 10), metalMat);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(sx, 0.42, 0.3);
    scene.add(hub);
  }

  // Front leg stand
  for (const sx of [-0.52, 0.52]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.36, 0.1), woodMat);
    leg.position.set(sx, 0.18, -0.98);
    scene.add(leg);
  }

  // Display glass case (etalase) + colorful sauce bottles
  const etalase = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.72, 1.32), glassMat);
  etalase.position.set(0, 1.6, 0.44);
  scene.add(etalase);

  const bottleColors = [0xd92626, 0x3b2a1a, 0xffc300];
  for (let i = 0; i < 3; i += 1) {
    const b = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.065, 0.3, 10),
      new THREE.MeshStandardMaterial({ color: bottleColors[i], roughness: 0.35 }),
    );
    b.position.set(-0.32 + i * 0.32, 1.4, 0.44);
    scene.add(b);
  }

  // Stainless dandang steamer pot + domed lid
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.56, 18), metalMat);
  pot.position.set(0, 1.52, -0.68);
  scene.add(pot);
  const lid = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), metalMat);
  lid.position.set(0, 1.8, -0.68);
  scene.add(lid);

  // Corner posts + slanted blue tarp roof
  for (const sx of [-0.66, 0.66]) {
    for (const sz of [-1.12, 1.12]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, 0.08), woodMat);
      post.position.set(sx, 1.72, sz);
      scene.add(post);
    }
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.12, 2.92), awningMat);
  roof.position.set(0, 2.3, 0);
  scene.add(roof);

  // Iconic front sign facing player (+Z)
  const frontSign = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.54), signMat);
  frontSign.position.set(0, 2.02, 1.48);
  scene.add(frontSign);

  const sideSign = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 0.6), signMat);
  sideSign.rotation.y = Math.PI / 2;
  sideSign.position.set(0.76, 0.78, 0);
  scene.add(sideSign);

  const sideSignL = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 0.6), signMat);
  sideSignL.rotation.y = -Math.PI / 2;
  sideSignL.position.set(-0.76, 0.78, 0);
  scene.add(sideSignL);

  // Push handles
  for (const sx of [-0.55, 0.55]) {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.65, 8), woodMat);
    handle.rotation.x = Math.PI / 2;
    handle.position.set(sx, 1.08, -1.5);
    scene.add(handle);
  }

  const idleClip = new THREE.AnimationClip('idle', 1.0, [
    posTrack('GerobakRoot', [0, 1.0], [[0, 0, 0], [0, 0, 0]]),
  ]);

  return { scene, animations: [idleClip], boneNames: [] };
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function exportGlb(
  exporter: GLTFExporter,
  scene: THREE.Group,
  animations: THREE.AnimationClip[],
): Promise<{ base64: string; bytes: number }> {
  const buf = await exporter.parseAsync(scene, { binary: true, animations });
  if (!(buf instanceof ArrayBuffer)) {
    throw new Error('GLTFExporter did not return binary ArrayBuffer');
  }
  return { base64: arrayBufferToBase64(buf), bytes: buf.byteLength };
}

async function run(): Promise<void> {
  try {
    const exporter = new GLTFExporter();
    const dog = buildDogAsset();
    const rider = buildRiderAsset();
    const gerobak = buildGerobakAsset();

    const [dogExp, riderExp, gerobakExp] = await Promise.all([
      exportGlb(exporter, dog.scene, dog.animations),
      exportGlb(exporter, rider.scene, rider.animations),
      exportGlb(exporter, gerobak.scene, gerobak.animations),
    ]);

    window.__KEBUT_GLB_RESULT__ = {
      dogBase64: dogExp.base64,
      riderBase64: riderExp.base64,
      gerobakBase64: gerobakExp.base64,
      stats: {
        dog: { animations: dog.animations.map((a) => a.name), bones: dog.boneNames, bytes: dogExp.bytes },
        rider: { animations: rider.animations.map((a) => a.name), bones: rider.boneNames, bytes: riderExp.bytes },
        gerobak: { animations: gerobak.animations.map((a) => a.name), bones: gerobak.boneNames, bytes: gerobakExp.bytes },
      },
    };
    window.__KEBUT_GLB_READY__ = true;
  } catch (err) {
    window.__KEBUT_GLB_ERROR__ = err instanceof Error ? err.stack ?? err.message : String(err);
    window.__KEBUT_GLB_READY__ = true;
  }
}

void run();
