import * as THREE from 'three';
import type { GameConfig } from '../core/types';
import type { ProceduralTexturePack } from './textures';
import { addInkOutline, makeToonMaterial } from './toon-material';

interface AlleySegment {
  readonly group: THREE.Group;
  readonly index: number;
}

export class AlleyPool {
  readonly root = new THREE.Group();
  private readonly segments: AlleySegment[] = [];
  private readonly segmentLength: number;
  private readonly totalLength: number;
  private readonly config: GameConfig;
  private readonly textures: ProceduralTexturePack;

  constructor(config: GameConfig, textures: ProceduralTexturePack) {
    this.config = config;
    this.textures = textures;
    this.segmentLength = config.world.segmentLength;
    this.totalLength = config.world.segmentCount * this.segmentLength;

    for (let i = 0; i < config.world.segmentCount; i += 1) {
      const group = this.buildSegment(i);
      group.position.z = 16 - i * this.segmentLength;
      this.root.add(group);
      this.segments.push({ group, index: i });
    }
  }

  private buildSegment(variantIndex: number): THREE.Group {
    const seg = new THREE.Group();
    const len = this.segmentLength;
    const roadW = this.config.world.roadWidth;
    const swW = this.config.world.sidewalkWidth;

    // 1. Cel-shaded paving-block alley surface (retains bump feel via crisp palette texture)
    const roadMat = makeToonMaterial({
      map: this.textures.roadAlbedo,
      color: 0xffffff,
    });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(roadW, len), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.receiveShadow = true;
    seg.add(road);

    // 2. Left & right curbs + sidewalks
    const swMat = makeToonMaterial({
      map: this.textures.sidewalkAlbedo,
    });
    const leftSw = new THREE.Mesh(new THREE.BoxGeometry(swW, 0.16, len), swMat);
    leftSw.position.set(-(roadW / 2 + swW / 2), 0.08, 0);
    leftSw.receiveShadow = true;
    seg.add(leftSw);

    const rightSw = new THREE.Mesh(new THREE.BoxGeometry(swW, 0.16, len), swMat);
    rightSw.position.set(roadW / 2 + swW / 2, 0.08, 0);
    rightSw.rotation.y = Math.PI;
    rightSw.receiveShadow = true;
    seg.add(rightSw);

    // 3. Asymmetric rumah petak with canopies, recessed windows, AC units, toren air & street props
    this.populateSideHouses(seg, -1, variantIndex, roadW, swW, len);
    this.populateSideHouses(seg, 1, variantIndex + 5, roadW, swW, len);

    // 4. Utility pole + sagging cables + warm alley bulb
    const poleSide = variantIndex % 2 === 0 ? -1 : 1;
    const poleX = poleSide * (roadW / 2 + 0.52);
    this.addUtilityPoleAndBulb(seg, poleX, poleSide, len, variantIndex);

    // 5. Alternating overhead spanduk warung, side banners, or festive bunting flags
    if (variantIndex % 3 === 0) {
      this.addOverheadBanner(seg, roadW, variantIndex);
    } else if (variantIndex % 3 === 1) {
      this.addOverheadBunting(seg, roadW, -len * 0.36);
      this.addSideBanner(seg, -poleSide * (roadW / 2 + swW - 0.12), variantIndex);
    } else {
      this.addSideBanner(seg, -poleSide * (roadW / 2 + swW - 0.12), variantIndex + 1);
    }

    return seg;
  }

  private populateSideHouses(
    seg: THREE.Group,
    side: -1 | 1,
    seed: number,
    roadW: number,
    swW: number,
    len: number,
  ): void {
    const houseCount = 2;
    const slotLen = len / houseCount;
    const fenceMat = makeToonMaterial({ color: side === -1 ? 0x5c646d : 0x4c5f56 });
    const darkTrimMat = makeToonMaterial({ color: 0x261e2c });
    const glassMat = makeToonMaterial({
      color: 0xffd280,
      emissive: 0xffa63a,
      emissiveIntensity: 0.42,
    });
    const darkWindowMat = makeToonMaterial({ color: 0x2b2838 });
    const woodMat = makeToonMaterial({ map: this.textures.woodPlank });
    const acMat = makeToonMaterial({ color: 0xdce0e4 });
    const canopyColors = [0x2a6f97, 0x3b7a57, 0x9c4a35, 0x5f6b78];

    for (let h = 0; h < houseCount; h += 1) {
      const idx = (seed + h * 2) % this.textures.wallVariants.length;
      const wallTex = this.textures.wallVariants[idx] ?? this.textures.wallVariants[0]!;
      const setback = ((seed + h * 3) % 3) * 0.32;
      const houseW = 4.6 + ((seed + h) % 2) * 1.1;
      const houseH = 3.9 + ((seed * 2 + h * 3) % 4) * 0.95;
      const houseD = slotLen - 0.5;
      const zCenter = -len / 2 + slotLen * (h + 0.5);
      const frontX = side * (roadW / 2 + swW + 0.42 + setback);
      const xCenter = frontX + side * (houseW / 2);

      const wallMat = makeToonMaterial({ map: wallTex });
      const body = new THREE.Mesh(new THREE.BoxGeometry(houseW, houseH, houseD), wallMat);
      body.position.set(xCenter, houseH / 2, zCenter);
      body.castShadow = true;
      body.receiveShadow = true;
      addInkOutline(body, 1.018);
      seg.add(body);

      // Sloped terracotta tile or corrugated seng roof seated snugly with ridge cap
      const useMetal = (seed + h) % 3 === 1;
      const roofMat = makeToonMaterial({
        map: useMetal ? this.textures.metalRoof : this.textures.roofTile,
      });
      const roof = new THREE.Mesh(new THREE.BoxGeometry(houseW + 1.35, 0.24, houseD + 0.42), roofMat);
      roof.position.set(xCenter - side * 0.35, houseH + 0.14, zCenter);
      roof.rotation.z = side * 0.16;
      roof.castShadow = true;
      addInkOutline(roof, 1.022);
      seg.add(roof);

      // Overhanging corrugated kanopi awning shading narrow front terrace
      if ((seed + h) % 2 === 0) {
        const canopyMat = makeToonMaterial({
          color: canopyColors[(seed + h) % canopyColors.length] ?? 0x2a6f97,
        });
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, houseD * 0.68), canopyMat);
        canopy.position.set(frontX - side * 0.68, 2.72, zCenter + 0.4);
        canopy.rotation.z = side * 0.2;
        canopy.castShadow = true;
        addInkOutline(canopy, 1.03);
        seg.add(canopy);
      }

      // Recessed-look front door with dark frame + sill
      const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.18, 1.18), darkTrimMat);
      doorFrame.position.set(frontX, 1.08, zCenter - 1.5);
      seg.add(doorFrame);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.02, 0.94), woodMat);
      door.position.set(frontX - side * 0.02, 1.02, zCenter - 1.5);
      seg.add(door);

      // Framed window with warm evening glow OR dark interior + iron teralis bars
      const litWindow = (seed + h) % 3 !== 0;
      const winOuter = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.32, 1.62), darkTrimMat);
      winOuter.position.set(frontX, 2.02, zCenter + 1.55);
      seg.add(winOuter);

      const winGlass = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 1.08, 1.38),
        litWindow ? glassMat : darkWindowMat,
      );
      winGlass.position.set(frontX - side * 0.02, 2.02, zCenter + 1.55);
      seg.add(winGlass);

      // Subtle teralis mullions
      for (const zOff of [-0.26, 0.26]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.08, 0.05), darkTrimMat);
        bar.position.set(frontX - side * 0.03, 2.02, zCenter + 1.55 + zOff);
        seg.add(bar);
      }

      // Outdoor AC unit on select walls
      if ((seed + h) % 3 === 2) {
        const ac = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.62, 0.92), acMat);
        ac.position.set(frontX - side * 0.24, 3.08, zCenter - 1.55);
        ac.castShadow = true;
        addInkOutline(ac, 1.04);
        seg.add(ac);
        const grille = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.48, 10), darkTrimMat);
        grille.rotation.z = Math.PI / 2;
        grille.position.set(frontX - side * 0.25, 3.08, zCenter - 1.55);
        seg.add(grille);
      }

      // Iconic rooftop Toren Air (blue or orange water tank!)
      if ((seed + h) % 4 === 1) {
        const tankColor = side === -1 ? 0x1971c2 : 0xe8590c;
        const tankMat = makeToonMaterial({ color: tankColor });
        const stand = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 0.95), darkTrimMat);
        stand.position.set(xCenter - side * 1.1, houseH + 0.55, zCenter + 1.8);
        seg.add(stand);
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.12, 12), tankMat);
        tank.position.set(xCenter - side * 1.1, houseH + 1.35, zCenter + 1.8);
        tank.castShadow = true;
        addInkOutline(tank, 1.045);
        seg.add(tank);
      }

      // Low front concrete/iron fence wall (*pagar*)
      const wallLowX = side * (roadW / 2 + swW + 0.08);
      const lowWall = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.92, houseD - 0.1),
        wallMat,
      );
      lowWall.position.set(wallLowX, 0.46, zCenter);
      lowWall.castShadow = true;
      lowWall.receiveShadow = true;
      seg.add(lowWall);

      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.52, houseD * 0.46),
        fenceMat,
      );
      rail.position.set(wallLowX, 1.15, zCenter + 1.1);
      seg.add(rail);

      // Rich randomized Indonesian neighborhood sidewalk props!
      const propKind = (seed * 3 + h) % 5;
      const propX = side * (roadW / 2 + 0.78);
      const propZ = zCenter + ((h === 0 ? 1 : -1) * 2.1);

      if (propKind === 0) {
        this.addBananaTree(seg, side * (roadW / 2 + swW + 0.25), propZ, side);
      } else if (propKind === 1) {
        this.addParkedScooter(seg, propX, propZ, side, (seed + h) % 3);
      } else if (propKind === 2) {
        this.addPlasticStoolsAndGalon(seg, propX, propZ, side);
      } else if (propKind === 3) {
        this.addPottedBush(seg, propX, propZ);
      }
    }
  }

  private addBananaTree(seg: THREE.Group, x: number, z: number, side: -1 | 1): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const trunkMat = makeToonMaterial({ color: 0x6f8b42 });
    const leafMat = makeToonMaterial({ color: 0x3b8c40, side: THREE.DoubleSide });

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 2.7, 7), trunkMat);
    trunk.position.y = 1.35;
    trunk.rotation.z = side * 0.12;
    trunk.castShadow = true;
    addInkOutline(trunk, 1.05);
    g.add(trunk);

    for (let i = 0; i < 5; i += 1) {
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 1.95), leafMat);
      const ang = (i / 5) * Math.PI * 2 + 0.3;
      leaf.position.set(-side * 0.22 + Math.sin(ang) * 0.65, 2.65 + (i % 2) * 0.2, Math.cos(ang) * 0.65);
      leaf.rotation.y = ang;
      leaf.rotation.x = 0.42;
      leaf.castShadow = true;
      g.add(leaf);
    }
    seg.add(g);
  }

  private addParkedScooter(seg: THREE.Group, x: number, z: number, side: -1 | 1, colorIdx: number): void {
    const bodyColors = [0xd63031, 0x1e272e, 0x2980b9];
    const bodyMat = makeToonMaterial({ color: bodyColors[colorIdx] ?? 0xd63031 });
    const darkMat = makeToonMaterial({ color: 0x1e2228 });
    const lampMat = makeToonMaterial({ color: 0xfff3bf, emissive: 0xffdd75, emissiveIntensity: 0.4 });

    const g = new THREE.Group();
    g.position.set(x, 0.16, z);
    // Parked casually angled beside sidewalk curb
    g.rotation.y = side * 0.36 + (side === -1 ? 0 : Math.PI);

    const wGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.12, 12);
    wGeo.rotateZ(Math.PI / 2);
    for (const wz of [-0.52, 0.52]) {
      const w = new THREE.Mesh(wGeo, darkMat);
      w.position.set(0, 0.24, wz);
      w.castShadow = true;
      g.add(w);
    }

    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 1.05), bodyMat);
    deck.position.set(0, 0.48, 0.04);
    deck.castShadow = true;
    addInkOutline(deck, 1.045);
    g.add(deck);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.72), darkMat);
    seat.position.set(0, 0.72, 0.22);
    g.add(seat);

    const frontShield = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.72, 0.24), bodyMat);
    frontShield.position.set(0, 0.74, -0.44);
    frontShield.rotation.x = -0.22;
    frontShield.castShadow = true;
    addInkOutline(frontShield, 1.045);
    g.add(frontShield);

    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.68, 6), darkMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 1.12, -0.34);
    g.add(bar);

    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.1), lampMat);
    lamp.position.set(0, 0.92, -0.56);
    g.add(lamp);

    seg.add(g);
  }

  private addPlasticStoolsAndGalon(seg: THREE.Group, x: number, z: number, side: -1 | 1): void {
    const stoolMat = makeToonMaterial({ color: side === -1 ? 0xd93829 : 0x2b8a3e });
    const galonMat = makeToonMaterial({ color: 0x339af0, transparent: true, opacity: 0.85 });

    const stool = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.42), stoolMat);
    stool.position.set(x, 0.38, z);
    stool.rotation.y = 0.25;
    stool.castShadow = true;
    addInkOutline(stool, 1.05);
    seg.add(stool);

    const galon = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.56, 10), galonMat);
    galon.position.set(x + side * 0.28, 0.44, z + 0.55);
    galon.castShadow = true;
    addInkOutline(galon, 1.05);
    seg.add(galon);
  }

  private addPottedBush(seg: THREE.Group, x: number, z: number): void {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.18, 0.42, 8),
      makeToonMaterial({ color: 0xb25435 }),
    );
    pot.position.set(x, 0.37, z);
    pot.castShadow = true;
    addInkOutline(pot, 1.05);
    seg.add(pot);

    const bush = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.36, 0),
      makeToonMaterial({ color: 0x3b8c40 }),
    );
    bush.position.set(x, 0.78, z);
    bush.castShadow = true;
    addInkOutline(bush, 1.05);
    seg.add(bush);
  }

  private addUtilityPoleAndBulb(
    seg: THREE.Group,
    poleX: number,
    poleSide: -1 | 1,
    len: number,
    variantIndex: number,
  ): void {
    const poleMat = makeToonMaterial({ color: 0x3a3742 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 7.6, 8), poleMat);
    pole.position.set(poleX, 3.8, -len * 0.18);
    pole.castShadow = true;
    seg.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.08), poleMat);
    arm.position.set(poleX - poleSide * 0.75, 5.45, -len * 0.18);
    seg.add(arm);

    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe8a3 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), bulbMat);
    bulb.position.set(poleX - poleSide * 1.4, 5.3, -len * 0.18);
    seg.add(bulb);

    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xffd07d,
      transparent: true,
      opacity: 0.055,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const halo = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.3, 12, 1, true), haloMat);
    halo.position.set(poleX - poleSide * 1.4, 4.15, -len * 0.18);
    seg.add(halo);

    // Messy authentic Indonesian tangled overhead cables
    const cableMat = new THREE.LineBasicMaterial({ color: 0x1d1622 });
    const wires = variantIndex % 2 === 0 ? 4 : 3;
    for (let c = 0; c < wires; c += 1) {
      const yTop = 6.95 - c * 0.28;
      const zOff = -len * 0.18 + (c - 1.2) * 0.28;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-this.config.world.roadWidth / 2 - 1.2, yTop, zOff),
        new THREE.Vector3((c % 2 === 0 ? -0.4 : 0.4), yTop - 1.0 - c * 0.2, zOff + 0.3),
        new THREE.Vector3(this.config.world.roadWidth / 2 + 1.2, yTop + 0.15, zOff - 0.15),
      );
      seg.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(12)), cableMat));
    }

    const longCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(poleX, 6.8, -len * 0.18),
      new THREE.Vector3(poleX * 0.96, 6.1, -len * 0.68),
      new THREE.Vector3(poleX, 6.8, -len * 1.18),
    );
    seg.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(longCurve.getPoints(10)), cableMat));
  }

  private addOverheadBunting(seg: THREE.Group, roadW: number, zOff: number): void {
    const flagColors = [0xe63928, 0xf5b700, 0x2ba876, 0x1c7ed6, 0xfff3dc];
    const lineMat = new THREE.LineBasicMaterial({ color: 0x1e1624 });
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-roadW / 2 - 0.8, 5.2, zOff),
      new THREE.Vector3(0, 4.35, zOff),
      new THREE.Vector3(roadW / 2 + 0.8, 5.2, zOff),
    );
    seg.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(16)), lineMat));

    const triGeo = new THREE.ConeGeometry(0.24, 0.48, 3);
    triGeo.rotateZ(Math.PI);
    for (let i = 1; i <= 9; i += 1) {
      const pt = curve.getPoint(i / 10);
      const flag = new THREE.Mesh(
        triGeo,
        makeToonMaterial({ color: flagColors[i % flagColors.length] ?? 0xe63928 }),
      );
      flag.position.set(pt.x, pt.y - 0.24, pt.z);
      seg.add(flag);
    }
  }

  private addOverheadBanner(seg: THREE.Group, roadW: number, idx: number): void {
    const tex = this.textures.banners[idx % this.textures.banners.length]!;
    const mat = makeToonMaterial({ map: tex, side: THREE.DoubleSide });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(roadW * 0.78, 1.48), mat);
    banner.position.set(0, 5.15, -this.segmentLength * 0.34);
    banner.castShadow = true;
    seg.add(banner);
  }

  private addSideBanner(seg: THREE.Group, x: number, idx: number): void {
    const tex = this.textures.banners[(idx + 2) % this.textures.banners.length]!;
    const mat = makeToonMaterial({ map: tex, side: THREE.DoubleSide });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.18), mat);
    banner.position.set(x, 3.55, 3.2);
    // Rotate plane front (+Z) inward toward the center of the alley so text reads cleanly
    banner.rotation.y = -Math.sign(x) * (Math.PI / 2);
    banner.castShadow = true;
    seg.add(banner);
  }

  update(dt: number, worldSpeed: number): void {
    const moveZ = worldSpeed * dt;
    const frontLimit = this.segmentLength + 8;

    for (const seg of this.segments) {
      seg.group.position.z += moveZ;
      if (seg.group.position.z > frontLimit) {
        seg.group.position.z -= this.totalLength;
      }
    }
  }

  reset(): void {
    for (let i = 0; i < this.segments.length; i += 1) {
      const seg = this.segments[i];
      if (seg) {
        seg.group.position.z = 16 - i * this.segmentLength;
      }
    }
  }

  dispose(): void {
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
        obj.geometry.dispose();
        const mat = obj.material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => m.dispose());
        } else {
          mat.dispose();
        }
      }
    });
  }
}
