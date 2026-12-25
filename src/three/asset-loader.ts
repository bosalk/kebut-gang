import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {
  AssetItemStatus,
  AssetsReport,
  GameConfig,
  ModelAssetConfig,
  PlayerAnimState,
} from '../core/types';
import { stylizeObjectToToon } from './toon-material';

export interface AnimatedRig {
  readonly root: THREE.Group;
  readonly model: THREE.Object3D;
  readonly mixer: THREE.AnimationMixer;
  readonly actions: Partial<Record<PlayerAnimState, THREE.AnimationAction>>;
  readonly animationsFound: readonly string[];
  readonly anchorBoneFound: string | null;
  activeAction: THREE.AnimationAction | null;
  activeState: PlayerAnimState | null;
  playState(state: PlayerAnimState, fadeSeconds?: number): void;
  update(dt: number, playbackSpeed?: number): void;
}

export interface LoadedGameAssets {
  readonly report: AssetsReport;
  readonly playerRig: THREE.Group | null;
  readonly dogRig: AnimatedRig | null;
  readonly riderRig: AnimatedRig | null;
  readonly gerobakTemplate: THREE.Object3D | null;
}

const GLB_MAGIC = 0x46546c67; // "glTF" little-endian

function matchClip(
  clips: readonly THREE.AnimationClip[],
  aliases: readonly string[],
): THREE.AnimationClip | null {
  for (const alias of aliases) {
    const key = alias.toLowerCase();
    const exact = clips.find((c) => c.name.toLowerCase() === key);
    if (exact) return exact;
  }
  for (const alias of aliases) {
    const key = alias.toLowerCase();
    const partial = clips.find((c) => c.name.toLowerCase().includes(key));
    if (partial) return partial;
  }
  return null;
}

function findAnchorBone(
  root: THREE.Object3D,
  candidates: readonly string[],
): THREE.Object3D | null {
  const lowered = candidates.map((c) => c.toLowerCase());
  let match: THREE.Object3D | null = null;
  root.traverse((obj) => {
    if (match) return;
    const name = obj.name.toLowerCase();
    if (lowered.some((cand) => name.includes(cand))) {
      match = obj;
    }
  });
  return match;
}

function normalizeModelTransform(
  model: THREE.Object3D,
  cfg: ModelAssetConfig,
): THREE.Group {
  const holder = new THREE.Group();
  holder.rotation.y = THREE.MathUtils.degToRad(cfg.facingYawDeg);
  holder.add(model);

  // Compute initial bounds for auto-scaling & Y=0 grounding
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder);
  const size = new THREE.Vector3();
  box.getSize(size);

  const measure = cfg.scaleMode === 'length' ? Math.max(size.z, 0.001) : Math.max(size.y, 0.001);
  const target = cfg.scaleMode === 'length' ? cfg.targetLength : cfg.targetHeight;
  const scale = target / measure;
  holder.scale.setScalar(scale);

  // Re-measure after scaling so feet sit strictly flush on Y = 0 and centered on X/Z
  holder.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(holder);
  const center = new THREE.Vector3();
  scaledBox.getCenter(center);
  holder.position.x -= center.x;
  holder.position.z -= center.z;
  holder.position.y -= scaledBox.min.y;

  model.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return holder;
}

function createAnimatedRig(gltf: GLTF, cfg: ModelAssetConfig): AnimatedRig {
  const normalizedHolder = normalizeModelTransform(gltf.scene, cfg);
  const root = new THREE.Group();
  root.add(normalizedHolder);

  const mixer = new THREE.AnimationMixer(gltf.scene);
  const actions: Partial<Record<PlayerAnimState, THREE.AnimationAction>> = {};
  const clips = gltf.animations;

  const mapState = (state: PlayerAnimState, aliases: readonly string[] | undefined, oneShot: boolean): void => {
    if (!aliases || aliases.length === 0) return;
    const clip = matchClip(clips, aliases);
    if (!clip) return;
    const action = mixer.clipAction(clip);
    if (oneShot) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
    }
    actions[state] = action;
  };

  mapState('idle', cfg.animations.idle, false);
  mapState('run', cfg.animations.run, false);
  mapState('jump', cfg.animations.jump, true);
  mapState('hit', cfg.animations.hit, true);
  mapState('duck', cfg.animations.duck, false);

  const anchorBone = cfg.riderAnchorBones ? findAnchorBone(gltf.scene, cfg.riderAnchorBones) : null;

  const rig: AnimatedRig = {
    root,
    model: gltf.scene,
    mixer,
    actions,
    animationsFound: clips.map((c) => c.name),
    anchorBoneFound: anchorBone ? anchorBone.name : null,
    activeAction: null,
    activeState: null,
    playState(state: PlayerAnimState, fadeSeconds = 0.16): void {
      if (this.activeState === state) return;
      const next =
        this.actions[state] ??
        (state === 'duck' ? this.actions.run : undefined) ??
        this.actions.idle ??
        this.actions.run ??
        Object.values(this.actions)[0];

      this.activeState = state;
      if (!next) return;
      if (next === this.activeAction) return;

      next.reset();
      next.enabled = true;
      next.setEffectiveWeight(1);
      next.play();
      if (this.activeAction) {
        this.activeAction.crossFadeTo(next, fadeSeconds, true);
      }
      this.activeAction = next;
    },
    update(dt: number, playbackSpeed = 1): void {
      this.mixer.timeScale = playbackSpeed;
      this.mixer.update(dt);
    },
  };

  rig.playState('idle', 0);
  return rig;
}

export class KebutGangAssetLoader {
  private readonly gltfLoader = new GLTFLoader();
  private readonly config: GameConfig;

  constructor(config: GameConfig) {
    this.config = config;
  }

  private async fetchAndParseGlb(
    url: string,
  ): Promise<{ ok: true; gltf: GLTF } | { ok: false; reason: string }> {
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) {
        return { ok: false, reason: `HTTP ${response.status} — file belum tersedia di ${url}` };
      }

      const contentType = response.headers.get('content-type') ?? '';
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength < 20) {
        return { ok: false, reason: 'File kosong atau corrupt (< 20 bytes)' };
      }

      // Guard against Vite SPA fallback returning index.html instead of a binary GLB!
      const magic = new DataView(buffer).getUint32(0, true);
      if (contentType.includes('text/html') || magic !== GLB_MAGIC) {
        return {
          ok: false,
          reason: `Bukan file binary .glb yang valid (kemungkinan file hilang di ${url})`,
        };
      }

      const gltf = await new Promise<GLTF>((resolve, reject) => {
        this.gltfLoader.parse(
          buffer,
          url.slice(0, url.lastIndexOf('/') + 1),
          resolve,
          (err) => reject(err instanceof Error ? err : new Error(String(err))),
        );
      });

      return { ok: true, gltf };
    } catch (error) {
      return {
        ok: false,
        reason: error instanceof Error ? error.message : 'Gagal memuat file .glb',
      };
    }
  }

  async loadAll(): Promise<LoadedGameAssets> {
    const [dogRes, riderRes, gerobakRes] = await Promise.all([
      this.fetchAndParseGlb(this.config.assets.dog.url),
      this.fetchAndParseGlb(this.config.assets.rider.url),
      this.fetchAndParseGlb(this.config.assets.gerobak.url),
    ]);

    let dogRig: AnimatedRig | null = null;
    let riderRig: AnimatedRig | null = null;
    let gerobakTemplate: THREE.Object3D | null = null;
    let playerRig: THREE.Group | null = null;

    const items: AssetItemStatus[] = [];

    if (dogRes.ok) {
      dogRig = createAnimatedRig(dogRes.gltf, this.config.assets.dog);
      stylizeObjectToToon(dogRig.model, 1.045);
      items.push({
        id: 'dog',
        label: this.config.assets.dog.label,
        url: this.config.assets.dog.url,
        required: this.config.assets.dog.required,
        loaded: true,
        reason: null,
        animationsFound: dogRig.animationsFound,
        anchorBoneFound: dogRig.anchorBoneFound,
      });
    } else {
      items.push({
        id: 'dog',
        label: this.config.assets.dog.label,
        url: this.config.assets.dog.url,
        required: this.config.assets.dog.required,
        loaded: false,
        reason: dogRes.reason,
        animationsFound: [],
        anchorBoneFound: null,
      });
    }

    if (riderRes.ok) {
      riderRig = createAnimatedRig(riderRes.gltf, this.config.assets.rider);
      stylizeObjectToToon(riderRig.model, 1.048);
      items.push({
        id: 'rider',
        label: this.config.assets.rider.label,
        url: this.config.assets.rider.url,
        required: this.config.assets.rider.required,
        loaded: true,
        reason: null,
        animationsFound: riderRig.animationsFound,
        anchorBoneFound: null,
      });
    } else {
      items.push({
        id: 'rider',
        label: this.config.assets.rider.label,
        url: this.config.assets.rider.url,
        required: this.config.assets.rider.required,
        loaded: false,
        reason: riderRes.reason,
        animationsFound: [],
        anchorBoneFound: null,
      });
    }

    if (gerobakRes.ok) {
      gerobakTemplate = normalizeModelTransform(gerobakRes.gltf.scene, this.config.assets.gerobak);
      stylizeObjectToToon(gerobakTemplate, 1.032);
      items.push({
        id: 'gerobak',
        label: this.config.assets.gerobak.label,
        url: this.config.assets.gerobak.url,
        required: this.config.assets.gerobak.required,
        loaded: true,
        reason: null,
        animationsFound: gerobakRes.gltf.animations.map((c) => c.name),
        anchorBoneFound: null,
      });
    } else {
      items.push({
        id: 'gerobak',
        label: this.config.assets.gerobak.label,
        url: this.config.assets.gerobak.url,
        required: this.config.assets.gerobak.required,
        loaded: false,
        reason: 'Memakai gerobak bakso prosedural kayu & kaca',
        animationsFound: [],
        anchorBoneFound: null,
      });
    }

    // IMPORTANT: Never substitute dog.glb or rider.glb with primitives or wireframe!
    if (dogRig && riderRig) {
      playerRig = new THREE.Group();
      playerRig.add(dogRig.root);

      const anchorBone =
        this.config.assets.dog.riderAnchorBones &&
        findAnchorBone(dogRig.model, this.config.assets.dog.riderAnchorBones);

      const mountOffset = this.config.assets.rider.mountOffset ?? [0, 0, 0];
      riderRig.root.position.set(mountOffset[0], mountOffset[1], mountOffset[2]);

      if (anchorBone) {
        // Counter-scale rider back to world units when attached inside a scaled skeleton bone
        const worldScale = new THREE.Vector3();
        anchorBone.getWorldScale(worldScale);
        riderRig.root.scale.set(
          1 / Math.max(worldScale.x, 0.001),
          1 / Math.max(worldScale.y, 0.001),
          1 / Math.max(worldScale.z, 0.001),
        );
        anchorBone.add(riderRig.root);
      } else {
        const fb = this.config.assets.dog.riderFallbackOffset ?? [0, 1.08, -0.05];
        const anchorNode = new THREE.Object3D();
        anchorNode.name = 'rider_fallback_anchor';
        anchorNode.position.set(fb[0], fb[1], fb[2]);
        anchorNode.add(riderRig.root);
        dogRig.root.add(anchorNode);
      }
    }

    const missingRequired = items.filter((item) => item.required && !item.loaded);
    return {
      report: {
        ready: missingRequired.length === 0,
        missingRequired,
        items,
      },
      playerRig,
      dogRig,
      riderRig,
      gerobakTemplate,
    };
  }
}
