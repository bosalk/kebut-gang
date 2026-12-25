import * as THREE from 'three';
import type { ObstacleEntity, ObstacleType, PickupEntity, PickupType } from '../core/types';
import type { ProceduralTexturePack } from './textures';
import { addInkOutline, makeToonMaterial } from './toon-material';

export class EntityVisualManager {
  readonly obstacleGroup = new THREE.Group();
  readonly pickupGroup = new THREE.Group();

  private readonly textures: ProceduralTexturePack;
  private readonly obstacleMeshes = new Map<number, THREE.Object3D>();
  private readonly pickupMeshes = new Map<number, THREE.Object3D>();
  private optionalGerobakTemplate: THREE.Object3D | null = null;

  constructor(textures: ProceduralTexturePack) {
    this.textures = textures;
  }

  setGerobakTemplate(template: THREE.Object3D | null): void {
    this.optionalGerobakTemplate = template;
  }

  sync(
    obstacles: readonly ObstacleEntity[],
    pickups: readonly PickupEntity[],
    elapsed: number,
  ): void {
    const aliveObs = new Set<number>();
    for (const obs of obstacles) {
      aliveObs.add(obs.id);
      let mesh = this.obstacleMeshes.get(obs.id);
      if (!mesh) {
        mesh = this.createObstacleVisual(obs.type, obs.variant);
        this.obstacleMeshes.set(obs.id, mesh);
        this.obstacleGroup.add(mesh);
      }

      if (obs.bashed) {
        mesh.position.set(
          obs.x + obs.bashOffsetX,
          obs.bashOffsetY,
          obs.z + obs.bashOffsetZ,
        );
        mesh.rotation.set(obs.bashRotX, obs.bashRotY, obs.bashRotZ);
      } else {
        mesh.position.set(obs.x, 0, obs.z);
        mesh.rotation.set(0, 0, 0);
        // Subtle breeze sway for hanging laundry clothes
        if (obs.type === 'tali_jemuran') {
          const clothRow = mesh.getObjectByName('laundry_row');
          if (clothRow) {
            clothRow.rotation.x = Math.sin(elapsed * 4.2 + obs.id) * 0.14;
          }
        }
      }
    }

    for (const [id, mesh] of this.obstacleMeshes.entries()) {
      if (!aliveObs.has(id)) {
        this.obstacleGroup.remove(mesh);
        this.obstacleMeshes.delete(id);
      }
    }

    const alivePickups = new Set<number>();
    for (const p of pickups) {
      if (p.collected) continue;
      alivePickups.add(p.id);
      let mesh = this.pickupMeshes.get(p.id);
      if (!mesh) {
        mesh = this.createPickupVisual(p.type);
        this.pickupMeshes.set(p.id, mesh);
        this.pickupGroup.add(mesh);
      }
      const bob = Math.sin(p.phaseOffset) * 0.15;
      mesh.position.set(p.x, p.y + bob, p.z);
      mesh.rotation.y = p.phaseOffset * (p.type === 'cabe_rawit' ? 1.5 : 1.1);
      if (p.type === 'cabe_rawit') {
        const pulse = 1 + Math.sin(p.phaseOffset * 2.2) * 0.1;
        mesh.scale.setScalar(pulse);
      }
    }

    for (const [id, mesh] of this.pickupMeshes.entries()) {
      if (!alivePickups.has(id)) {
        this.pickupGroup.remove(mesh);
        this.pickupMeshes.delete(id);
      }
    }
  }

  private createObstacleVisual(type: ObstacleType, variant: number): THREE.Object3D {
    switch (type) {
      case 'gerobak_bakso':
        if (this.optionalGerobakTemplate) {
          return this.optionalGerobakTemplate.clone(true);
        }
        return this.buildProceduralGerobak();
      case 'kardus':
        return this.buildKardus(variant);
      case 'pot_tanaman':
        return this.buildPotTanaman(variant);
      case 'polisi_tidur':
        return this.buildPolisiTidur();
      case 'tali_jemuran':
        return this.buildTaliJemuran(variant);
    }
  }

  private buildProceduralGerobak(): THREE.Group {
    const g = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodPlank, roughness: 0.78 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xbac3cb, roughness: 0.3, metalness: 0.78 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xdff6ff,
      transparent: true,
      opacity: 0.42,
      roughness: 0.1,
      metalness: 0.25,
    });
    const awningMat = new THREE.MeshStandardMaterial({ color: 0x1c6eb8, roughness: 0.75 });
    const signMat = new THREE.MeshStandardMaterial({
      map: this.textures.banners[0],
      side: THREE.DoubleSide,
      roughness: 0.65,
    });

    // Lower wooden cabinet
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.92, 2.5), woodMat);
    base.position.set(0, 0.76, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    // Side wheels + front castor
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 16);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.85 });
    const wLeft = new THREE.Mesh(wheelGeo, wheelMat);
    wLeft.position.set(-0.82, 0.42, 0.3);
    wLeft.castShadow = true;
    g.add(wLeft);
    const wRight = new THREE.Mesh(wheelGeo, wheelMat);
    wRight.position.set(0.82, 0.42, 0.3);
    wRight.castShadow = true;
    g.add(wRight);

    // Upper display glass case (etalase bakso)
    const etalase = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.72, 1.35), glassMat);
    etalase.position.set(0, 1.58, 0.45);
    g.add(etalase);

    // Stainless dandang steamer pot on counter
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.56, 16), metalMat);
    pot.position.set(0, 1.5, -0.68);
    pot.castShadow = true;
    g.add(pot);

    // Vertical wooden corner posts
    for (const sx of [-0.66, 0.66]) {
      for (const sz of [-1.12, 1.12]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, 0.08), woodMat);
        post.position.set(sx, 1.72, sz);
        g.add(post);
      }
    }

    // Slanted blue tarp roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.12, 2.9), awningMat);
    roof.position.set(0, 2.3, 0);
    roof.castShadow = true;
    g.add(roof);

    // Iconic front BAKSO banner facing player
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.54), signMat);
    sign.position.set(0, 2.02, 1.48);
    g.add(sign);

    // Rear handles
    for (const sx of [-0.55, 0.55]) {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.65, 8), woodMat);
      handle.rotation.x = Math.PI / 2;
      handle.position.set(sx, 1.08, -1.48);
      g.add(handle);
    }

    return g;
  }

  private buildKardus(variant: number): THREE.Group {
    const g = new THREE.Group();
    const boxMat = makeToonMaterial({ map: this.textures.cardboard });

    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 0.85), boxMat);
    b1.position.set(-0.26, 0.31, 0);
    b1.rotation.y = 0.08;
    b1.castShadow = true;
    b1.receiveShadow = true;
    addInkOutline(b1, 1.04);
    g.add(b1);

    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.72), boxMat);
    b2.position.set(0.36, 0.28, -0.08);
    b2.rotation.y = -0.14;
    b2.castShadow = true;
    addInkOutline(b2, 1.04);
    g.add(b2);

    if (variant !== 1) {
      const b3 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.48, 0.64), boxMat);
      b3.position.set(-0.18, 0.86, 0.05);
      b3.rotation.y = -0.22;
      b3.castShadow = true;
      addInkOutline(b3, 1.04);
      g.add(b3);
    }
    return g;
  }

  private buildPotTanaman(variant: number): THREE.Group {
    const g = new THREE.Group();
    const potColors = [0xb35234, 0x8f4028, 0xbf633b];
    const potMat = makeToonMaterial({
      color: potColors[variant % potColors.length] ?? 0xb35234,
    });
    const soilMat = makeToonMaterial({ color: 0x3b2a1e });
    const leafMat = makeToonMaterial({ color: 0x2f8a40 });
    const leafEdgeMat = makeToonMaterial({ color: 0x73b843 });

    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.38, 0.62, 14), potMat);
    pot.position.y = 0.31;
    pot.castShadow = true;
    pot.receiveShadow = true;
    addInkOutline(pot, 1.045);
    g.add(pot);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.05, 8, 16), potMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.61;
    addInkOutline(rim, 1.05);
    g.add(rim);

    const soil = new THREE.Mesh(new THREE.CircleGeometry(0.5, 12), soilMat);
    soil.rotation.x = -Math.PI / 2;
    soil.position.y = 0.58;
    g.add(soil);

    // Tall lidah mertua / palm blades
    for (let i = 0; i < 6; i += 1) {
      const blade = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.75 + (i % 2) * 0.22, 6),
        i % 2 === 0 ? leafMat : leafEdgeMat,
      );
      const ang = (i / 6) * Math.PI * 2;
      blade.position.set(Math.cos(ang) * 0.2, 0.9, Math.sin(ang) * 0.2);
      blade.rotation.z = -Math.cos(ang) * 0.26;
      blade.rotation.x = Math.sin(ang) * 0.26;
      blade.castShadow = true;
      addInkOutline(blade, 1.06);
      g.add(blade);
    }
    return g;
  }

  private buildPolisiTidur(): THREE.Group {
    const g = new THREE.Group();
    const bumpMat = makeToonMaterial({ map: this.textures.speedBump });
    const geo = new THREE.CylinderGeometry(0.58, 0.58, 2.2, 16, 1, false, 0, Math.PI);
    geo.rotateZ(Math.PI / 2);
    const hump = new THREE.Mesh(geo, bumpMat);
    hump.scale.set(1, 1.18, 1.08);
    hump.position.y = 0;
    hump.castShadow = true;
    hump.receiveShadow = true;
    addInkOutline(hump, 1.03);
    g.add(hump);
    return g;
  }

  private buildTaliJemuran(variant: number): THREE.Group {
    const g = new THREE.Group();
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0xa4884c, roughness: 0.8 });
    const ropeMat = new THREE.MeshBasicMaterial({ color: 0x2a2520 });

    // Left & right bamboo poles framing the lane
    for (const sx of [-1.05, 1.05]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 2.65, 8), bambooMat);
      pole.position.set(sx, 1.325, 0);
      pole.castShadow = true;
      g.add(pole);
    }

    // Horizontal clothesline rope high above slide clearance
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.15, 6), ropeMat);
    rope.rotation.z = Math.PI / 2;
    rope.position.y = 2.42;
    g.add(rope);

    // Colorful hanging laundry pivot group for breezy sway
    const laundryRow = new THREE.Group();
    laundryRow.name = 'laundry_row';
    laundryRow.position.y = 2.42;

    const pieces = [
      { x: -0.62, w: 0.52, h: 1.16, pat: (variant + 0) % this.textures.laundryPatterns.length },
      { x: 0.0, w: 0.62, h: 1.24, pat: (variant + 1) % this.textures.laundryPatterns.length },
      { x: 0.62, w: 0.48, h: 1.12, pat: (variant + 2) % this.textures.laundryPatterns.length },
    ];
    for (const p of pieces) {
      const mat = new THREE.MeshStandardMaterial({
        map: this.textures.laundryPatterns[p.pat],
        side: THREE.DoubleSide,
        roughness: 0.9,
      });
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.h), mat);
      cloth.position.set(p.x, -p.h / 2 - 0.02, 0);
      cloth.castShadow = true;
      laundryRow.add(cloth);
    }
    g.add(laundryRow);
    return g;
  }

  private createPickupVisual(type: PickupType): THREE.Object3D {
    const g = new THREE.Group();
    if (type === 'pentol') {
      // Skewer of glossy golden bakso pentol balls
      const stick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 1.05, 6),
        new THREE.MeshStandardMaterial({ color: 0xd9b382, roughness: 0.7 }),
      );
      stick.rotation.z = 0.25;
      g.add(stick);

      const ballMat = makeToonMaterial({
        color: 0xf4c56a,
        emissive: 0x9c6211,
        emissiveIntensity: 0.35,
      });
      for (const yOff of [-0.22, 0.05, 0.32]) {
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), ballMat);
        ball.position.set(-yOff * 0.22, yOff, 0);
        ball.castShadow = true;
        addInkOutline(ball, 1.09);
        g.add(ball);
      }
      return g;
    }

    if (type === 'tulang_emas') {
      // Shiny golden bone
      const goldMat = makeToonMaterial({
        color: 0xffd43b,
        emissive: 0xb87700,
        emissiveIntensity: 0.48,
      });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.72, 10), goldMat);
      shaft.rotation.z = Math.PI / 2;
      addInkOutline(shaft, 1.08);
      g.add(shaft);
      for (const sx of [-0.36, 0.36]) {
        for (const sy of [-0.1, 0.1]) {
          const knob = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), goldMat);
          knob.position.set(sx, sy, 0);
          addInkOutline(knob, 1.08);
          g.add(knob);
        }
      }
      g.rotation.z = 0.35;
      return g;
    }

    // Fiery Cabe Rawit chili boost pickup!
    const chiliMat = makeToonMaterial({
      color: 0xff2f1f,
      emissive: 0xff4500,
      emissiveIntensity: 0.85,
    });
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.92, 12), chiliMat);
    body.rotation.z = Math.PI + 0.32;
    body.castShadow = true;
    addInkOutline(body, 1.08);
    g.add(body);

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.06, 0.26, 8),
      new THREE.MeshStandardMaterial({ color: 0x2b8a3e, roughness: 0.7 }),
    );
    stem.position.set(0.16, 0.45, 0);
    stem.rotation.z = -0.35;
    g.add(stem);

    // Subtle glowing ring around Cabe Rawit so players spot it instantly
    const aura = new THREE.Mesh(
      new THREE.TorusGeometry(0.54, 0.045, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0xff922b, transparent: true, opacity: 0.75 }),
    );
    g.add(aura);
    return g;
  }

  clear(): void {
    for (const mesh of this.obstacleMeshes.values()) {
      this.obstacleGroup.remove(mesh);
    }
    this.obstacleMeshes.clear();

    for (const mesh of this.pickupMeshes.values()) {
      this.pickupGroup.remove(mesh);
    }
    this.pickupMeshes.clear();
  }
}
