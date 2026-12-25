import * as THREE from 'three';
import type { GameConfig } from '../core/types';

export interface GoldenHourAtmosphere {
  readonly group: THREE.Group;
  readonly sunLight: THREE.DirectionalLight;
  readonly update: (dt: number, worldSpeed: number) => void;
  readonly dispose: () => void;
}

function buildHorizonSkyline(): THREE.Group {
  const skyline = new THREE.Group();
  const farSilMat = new THREE.MeshBasicMaterial({ color: 0x6f4a60, fog: true });
  const midSilMat = new THREE.MeshBasicMaterial({ color: 0x4f354a, fog: true });
  const leafMat = new THREE.MeshBasicMaterial({ color: 0x3b2c3e, fog: true });

  // Distant stepped Jakarta/kampung rooftops spanning horizon behind the gang
  for (let i = -9; i <= 9; i += 1) {
    const w = 7 + Math.abs(Math.sin(i * 1.9)) * 8;
    const h = 11 + Math.abs(Math.cos(i * 2.7)) * 16;
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, 4),
      i % 2 === 0 ? farSilMat : midSilMat,
    );
    b.position.set(i * 6.5, h / 2 - 1, -118 - (Math.abs(i) % 3) * 6);
    skyline.add(b);
  }

  // Iconic distant mosque dome (kubah masjid) + thin minaret silhouette
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(4.4, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    farSilMat,
  );
  dome.position.set(-14, 18.5, -116);
  skyline.add(dome);
  const minaret = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 26, 8), farSilMat);
  minaret.position.set(-8.2, 13, -116);
  skyline.add(minaret);

  // Elevated neighborhood water tower (toren air / menara air) on right skyline
  const towerFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.8, 19, 6), midSilMat);
  towerFrame.position.set(15.5, 9.5, -110);
  skyline.add(towerFrame);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 4.4, 12), midSilMat);
  tank.position.set(15.5, 21.2, -110);
  skyline.add(tank);

  // Telecom BTS tower lattice hint
  const bts = new THREE.Mesh(new THREE.ConeGeometry(1.1, 30, 4), farSilMat);
  bts.position.set(4.5, 15, -124);
  skyline.add(bts);

  // Distant palm / coconut silhouettes framing the alley vanishing point
  for (const tx of [-9.2, 8.8]) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 14, 6), leafMat);
    trunk.position.set(tx, 7, -96);
    trunk.rotation.z = tx < 0 ? -0.14 : 0.12;
    skyline.add(trunk);

    for (let f = 0; f < 5; f += 1) {
      const ang = (f / 5) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.15, 5.2), leafMat);
      frond.position.set(tx + (tx < 0 ? 1.0 : -0.9), 13.8, -96);
      frond.rotation.y = ang;
      frond.rotation.x = 0.25;
      skyline.add(frond);
    }
  }

  return skyline;
}

export function createGoldenHourAtmosphere(
  scene: THREE.Scene,
  config: GameConfig,
  dustSprite: THREE.Texture,
): GoldenHourAtmosphere {
  const group = new THREE.Group();

  // Soft peach-apricot golden-hour fog blending into twilight skyline (not garish neon orange!)
  const horizonFogColor = new THREE.Color(0xf2b88b);
  scene.fog = new THREE.Fog(horizonFogColor, config.world.fogNear + 4, config.world.fogFar);
  scene.background = horizonFogColor;

  // Painterly twilight sky dome: soft apricot horizon → dusty rose → cool periwinkle zenith
  const skyGeo = new THREE.SphereGeometry(215, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color(0x2d3e6e) },
      uMidColor: { value: new THREE.Color(0xd27a6c) },
      uHorizonColor: { value: new THREE.Color(0xffd29d) },
      uSunDir: { value: new THREE.Vector3(-0.24, 0.17, -0.95).normalize() },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.30, h));
        col = mix(col, uZenithColor, smoothstep(0.24, 0.86, h));

        // Tasteful smaller sun disc + subtle layered warm haze
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += vec3(1.0, 0.72, 0.44) * pow(sunAmt, 14.0) * 0.45;
        col += vec3(1.0, 0.94, 0.82) * smoothstep(0.9980, 0.9994, sunAmt) * 0.95;

        // Soft horizontal twilight cloud wisps (smooth painterly gradient, zero vertical banding)
        vec2 cloudUv = dir.xz / max(0.22, h + 0.14);
        float w1 = sin(cloudUv.x * 1.15 + uTime * 0.04) * cos(cloudUv.y * 0.85 - uTime * 0.02);
        float w2 = sin(cloudUv.x * 2.1 - cloudUv.y * 1.2 + uTime * 0.03);
        float cloud = smoothstep(0.18, 0.72, w1 * 0.65 + w2 * 0.35);
        float cloudMask = smoothstep(0.06, 0.18, h) * (1.0 - smoothstep(0.28, 0.56, h));
        col = mix(col, vec3(1.0, 0.86, 0.74), cloud * cloudMask * 0.36);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyDome);

  // Horizon silhouette kampung skyline (kubah masjid, toren air, BTS, pohon kelapa)
  const skyline = buildHorizonSkyline();
  group.add(skyline);

  // Warm-key / Cool-violet shadow split — classic indie cel-shaded color harmony!
  const hemiLight = new THREE.HemisphereLight(0xffe0b8, 0x3b2f4e, 1.15);
  group.add(hemiLight);

  // Golden-hour key directional sunlight casting crisp long stylized shadows
  const sunLight = new THREE.DirectionalLight(0xffcb8c, 2.25);
  sunLight.position.set(-16, 15, -22);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 92;
  const d = 22;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  group.add(sunLight);
  group.add(sunLight.target);
  sunLight.target.position.set(0, 0, -12);

  // Cool twilight rim light separating player silhouette cleanly from street background
  const rimLight = new THREE.DirectionalLight(0xb8a6e8, 0.72);
  rimLight.position.set(12, 8, 16);
  group.add(rimLight);

  // Floating golden dust motes drifting across the alley
  const dustCount = config.world.dustCount;
  const positions = new Float32Array(dustCount * 3);
  const speeds = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 14;
    positions[i * 3 + 1] = 0.6 + Math.random() * 5.8;
    positions[i * 3 + 2] = -Math.random() * 88 + 10;
    speeds[i] = 0.35 + Math.random() * 0.7;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const dustMat = new THREE.PointsMaterial({
    size: 0.24,
    map: dustSprite,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: 0xffe09c,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);

  let elapsed = 0;

  return {
    group,
    sunLight,
    update(dt: number, worldSpeed: number): void {
      elapsed += dt;
      skyMat.uniforms['uTime']!.value = elapsed;

      const attr = dustGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < dustCount; i += 1) {
        const idx = i * 3;
        const speedMul = speeds[i] ?? 0.5;
        arr[idx] = (arr[idx] ?? 0) + Math.sin(elapsed * 1.1 + i) * dt * 0.22;
        arr[idx + 1] = (arr[idx + 1] ?? 1) + Math.cos(elapsed * 0.8 + i * 0.7) * dt * 0.14;
        arr[idx + 2] = (arr[idx + 2] ?? 0) + worldSpeed * speedMul * dt * 0.55;
        if ((arr[idx + 2] ?? 0) > 12) {
          arr[idx + 2] = -82 - Math.random() * 14;
          arr[idx] = (Math.random() - 0.5) * 14;
          arr[idx + 1] = 0.6 + Math.random() * 5.8;
        }
      }
      attr.needsUpdate = true;
    },
    dispose(): void {
      skyGeo.dispose();
      skyMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
    },
  };
}
