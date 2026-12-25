import * as THREE from 'three';
import { AudioManager } from '../audio/audio-manager';
import { GameEngine } from '../core/game-engine';
import type { GameEvent, GameSnapshot, InputAction } from '../core/types';
import { AlleyPool } from './alley-pool';
import { KebutGangAssetLoader, type AnimatedRig } from './asset-loader';
import { CameraRig } from './camera-rig';
import { EntityVisualManager } from './obstacles';
import { ParticleSystem } from './particles';
import { createGoldenHourAtmosphere, type GoldenHourAtmosphere } from './sky-and-atmosphere';
import { createProceduralTexturePack, type ProceduralTexturePack } from './textures';
import { getContactShadowTexture } from './toon-material';

export interface SceneControllerCallbacks {
  onSnapshot: (snapshot: GameSnapshot) => void;
}

export class SceneController {
  readonly engine: GameEngine;
  readonly audio: AudioManager;

  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: SceneControllerCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly textures: ProceduralTexturePack;
  private readonly atmosphere: GoldenHourAtmosphere;
  private readonly alleyPool: AlleyPool;
  private readonly entities: EntityVisualManager;
  private readonly particles: ParticleSystem;
  private readonly cameraRig: CameraRig;
  private readonly assetLoader: KebutGangAssetLoader;

  private playerRig: THREE.Group | null = null;
  private dogRig: AnimatedRig | null = null;
  private riderRig: AnimatedRig | null = null;
  private boostGlowLight: THREE.PointLight;
  private contactShadow: THREE.Mesh;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsedVisual = 0;
  private uiAccum = 0;
  private boostParticleAccum = 0;
  private steamAccum = 0;
  private squashVel = 0;
  private squashAmount = 0;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, engine: GameEngine, callbacks: SceneControllerCallbacks) {
    this.canvas = canvas;
    this.engine = engine;
    this.callbacks = callbacks;
    this.audio = new AudioManager(engine.config);
    this.audio.setMuted(engine.getSnapshot().muted);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.textures = createProceduralTexturePack();
    this.atmosphere = createGoldenHourAtmosphere(this.scene, engine.config, this.textures.dustSprite);
    this.scene.add(this.atmosphere.group);

    this.alleyPool = new AlleyPool(engine.config, this.textures);
    this.scene.add(this.alleyPool.root);

    this.entities = new EntityVisualManager(this.textures);
    this.scene.add(this.entities.obstacleGroup);
    this.scene.add(this.entities.pickupGroup);

    this.particles = new ParticleSystem(this.textures.dustSprite);
    this.scene.add(this.particles.points);

    // Subtle fiery warm aura under player during Cabe Rawit boost
    this.boostGlowLight = new THREE.PointLight(0xff4f1a, 0, 10);
    this.boostGlowLight.position.set(0, 1.4, 0);
    this.scene.add(this.boostGlowLight);

    // Grounded contact shadow blob for crisp depth perception (scales & fades on jump!)
    const csGeo = new THREE.PlaneGeometry(2.1, 2.5);
    const csMat = new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.contactShadow = new THREE.Mesh(csGeo, csMat);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.set(0, 0.03, 0);
    this.scene.add(this.contactShadow);

    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.cameraRig = new CameraRig(engine.config, Math.max(0.1, w / Math.max(1, h)));
    this.renderer.setSize(w, h, false);

    this.assetLoader = new KebutGangAssetLoader(engine.config);

    this.engine.onEvent(this.handleGameEvent);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);

    void this.reloadAssets();
    this.startLoop();
  }

  async reloadAssets(): Promise<void> {
    if (this.playerRig) {
      this.scene.remove(this.playerRig);
      this.playerRig = null;
      this.dogRig = null;
      this.riderRig = null;
    }

    const loaded = await this.assetLoader.loadAll();
    if (this.disposed) return;

    this.entities.setGerobakTemplate(loaded.gerobakTemplate);
    this.playerRig = loaded.playerRig;
    this.dogRig = loaded.dogRig;
    this.riderRig = loaded.riderRig;

    if (this.playerRig) {
      this.scene.add(this.playerRig);
    }

    this.engine.setAssetsReport(loaded.report);
    this.emitSnapshotNow();
  }

  handleAction(action: InputAction): void {
    this.audio.unlock();
    this.engine.queueInput(action);
  }

  startGame(): void {
    this.audio.unlock();
    if (this.engine.startRun()) {
      this.alleyPool.reset();
      this.entities.clear();
      this.particles.clear();
      this.cameraRig.reset();
      this.audio.startBgm();
      this.emitSnapshotNow();
    }
  }

  togglePause(): void {
    const phase = this.engine.getPhase();
    if (phase === 'playing') {
      this.engine.pause();
      this.emitSnapshotNow();
    } else if (phase === 'paused') {
      this.engine.resume();
      this.lastTimestamp = performance.now();
      this.emitSnapshotNow();
    }
  }

  toggleMute(): void {
    const muted = this.engine.toggleMute();
    this.audio.setMuted(muted);
    this.emitSnapshotNow();
  }

  togglePreview(): void {
    const isPreview = this.engine.getPhase() === 'preview';
    this.engine.setPreviewMode(!isPreview);
    this.emitSnapshotNow();
  }

  returnToMenu(): void {
    this.engine.returnToMenu();
    this.entities.clear();
    this.particles.clear();
    this.alleyPool.reset();
    this.cameraRig.reset();
    this.audio.stopBgm();
    this.emitSnapshotNow();
  }

  private emitSnapshotNow(): void {
    this.callbacks.onSnapshot(this.engine.getSnapshot());
  }

  private readonly handleGameEvent = (event: GameEvent): void => {
    switch (event.type) {
      case 'reset':
        this.entities.clear();
        this.particles.clear();
        break;
      case 'lane_change':
        this.audio.playSfx('lane');
        break;
      case 'jump':
        this.audio.playSfx('jump');
        this.squashAmount = 0.2;
        this.particles.emitBurst(
          this.engine.player.x,
          0.15,
          this.engine.player.z,
          9,
          0xe9c98f,
          3.4,
          1.4,
          0.42,
        );
        break;
      case 'land':
        this.squashAmount = -0.22;
        this.particles.emitBurst(event.x, 0.12, event.z, 10, 0xd8b279, 4.2, 0.9, 0.4);
        this.cameraRig.addShake(0.14);
        break;
      case 'slide':
        this.audio.playSfx('slide');
        this.particles.emitBurst(event.x, 0.15, event.z + 0.4, 8, 0xe2be83, 3.2, 0.6, 0.35);
        break;
      case 'footstep':
        this.particles.emitBurst(event.x, 0.08, event.z + 0.45, 2, 0xdab982, 1.5, 0.5, 0.32);
        break;
      case 'pickup': {
        const pitch = Math.min(1.55, 1 + (event.combo - 1) * 0.06);
        if (event.pickupType === 'cabe_rawit') {
          this.particles.emitBurst(event.x, event.y, event.z, 24, 0xff451f, 6.2, 3.6, 0.65);
          this.cameraRig.addShake(0.32);
        } else {
          this.audio.playSfx('pickup', pitch);
          const col = event.pickupType === 'tulang_emas' ? 0xffd43b : 0xffaa42;
          this.particles.emitBurst(event.x, event.y, event.z, 10, col, 4.2, 2.2, 0.45);
        }
        break;
      }
      case 'boost_start':
        this.audio.playSfx('boost');
        break;
      case 'boost_end':
        break;
      case 'obstacle_bash':
        this.audio.playSfx('bash');
        this.cameraRig.addShake(0.45);
        this.particles.emitBurst(event.x, event.y, event.z, 20, 0xff8b2b, 7.5, 4.2, 0.62);
        break;
      case 'crash':
        this.audio.playSfx('hit');
        this.audio.stopBgm();
        this.cameraRig.addShake(0.95);
        this.particles.emitBurst(event.x, event.y, event.z, 28, 0xf5b700, 7.8, 4.5, 0.72);
        this.emitSnapshotNow();
        break;
      case 'gameover':
        this.audio.playSfx('gameover');
        this.emitSnapshotNow();
        break;
    }
  };

  private readonly handleResize = (): void => {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.cameraRig.resize(w, h);
  };

  private startLoop(): void {
    this.lastTimestamp = performance.now();
    const tick = (now: number): void => {
      if (this.disposed) return;
      this.rafId = window.requestAnimationFrame(tick);

      const rawDt = Math.max(0, (now - this.lastTimestamp) / 1000);
      this.lastTimestamp = now;
      const dt = Math.min(rawDt, this.engine.config.physics.maxDt);

      this.engine.update(rawDt);
      const phase = this.engine.getPhase();
      this.elapsedVisual += dt;

      // Ambient world scroll during menu/missing_assets/preview keeps golden-hour alley alive!
      const worldSpeed =
        phase === 'playing'
          ? this.engine.getSpeed()
          : phase === 'preview'
            ? 8.5
            : phase === 'menu' || phase === 'missing_assets' || phase === 'loading'
              ? 4.2
              : 0;

      if (phase !== 'paused') {
        this.alleyPool.update(dt, worldSpeed);
        this.atmosphere.update(dt, worldSpeed);
        this.particles.update(dt, worldSpeed);
      }

      // Sync obstacles & pickups
      this.entities.sync(this.engine.obstacles, this.engine.pickups, this.elapsedVisual);

      // Ambient steam rising gently from visible Gerobak Bakso steamer pots
      this.steamAccum += dt;
      if (this.steamAccum >= 0.18 && phase !== 'paused') {
        this.steamAccum = 0;
        for (const obs of this.engine.obstacles) {
          if (obs.type === 'gerobak_bakso' && !obs.bashed && obs.z > -58 && obs.z < 6) {
            this.particles.emitBurst(obs.x, 1.95, obs.z - 0.65, 1, 0xfff6eb, 0.55, 2.2, 0.95);
          }
        }
      }

      // Sync loaded GLB player rig (zero primitives!)
      this.syncPlayerRig(dt, phase);

      // Update CSS vignette / speed lines attribute during Cabe Rawit boost
      const appEl = document.getElementById('app');
      if (appEl) {
        const boosting = phase === 'playing' && this.engine.player.boostTimer > 0;
        appEl.dataset['boost'] = boosting ? '1' : '0';
      }

      // Camera bobbing, roll, FOV surge, shake, preview drift
      this.cameraRig.update(dt, phase, this.engine.player);

      this.renderer.render(this.scene, this.cameraRig.camera);

      // Throttle HUD updates to ~20Hz to keep DOM super light
      this.uiAccum += dt;
      if (this.uiAccum >= 0.05) {
        this.uiAccum = 0;
        this.emitSnapshotNow();
      }
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  private syncPlayerRig(dt: number, phase: string): void {
    const p = this.engine.player;
    const isBoost = p.boostTimer > 0 && phase === 'playing';
    this.boostGlowLight.intensity = isBoost ? 2.6 + Math.sin(this.elapsedVisual * 22) * 0.6 : 0;
    this.boostGlowLight.position.set(p.x, p.y + 1.15, p.z + 0.35);

    if (isBoost) {
      this.boostParticleAccum += dt;
      if (this.boostParticleAccum >= 0.03) {
        this.boostParticleAccum = 0;
        this.particles.emitBurst(p.x, p.y + 0.35, p.z + 0.8, 3, 0xff4f1a, 2.8, 1.2, 0.38);
        this.particles.emitBurst(p.x, p.y + 0.55, p.z + 0.7, 2, 0xffd43b, 2.2, 1.4, 0.34);
      }
    }

    if (!this.playerRig || !this.dogRig || !this.riderRig) {
      this.contactShadow.visible = false;
      return;
    }

    // Contact shadow tracks player XZ on Y=0.03 and shrinks smoothly during jumps
    this.contactShadow.visible = phase !== 'crashing' && phase !== 'gameover';
    this.contactShadow.position.set(p.x, 0.03, p.z);
    const heightRatio = Math.max(0.35, 1 - p.y * 0.22);
    this.contactShadow.scale.set(heightRatio, heightRatio, 1);
    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.68 * heightRatio;

    // Springy squash & stretch decay
    const springK = 140;
    const damp = 14;
    this.squashVel += (-springK * this.squashAmount - damp * this.squashVel) * dt;
    this.squashAmount += this.squashVel * dt;

    if (phase === 'crashing' || phase === 'gameover') {
      this.playerRig.position.set(
        p.x + p.ragdollPosX,
        p.y + p.ragdollPosY,
        p.z + p.ragdollPosZ,
      );
      this.playerRig.rotation.set(p.ragdollRotX, p.ragdollRotY, p.ragdollRotZ);
      this.playerRig.scale.set(1, 1, 1);
      this.dogRig.playState('hit', 0.08);
      this.riderRig.playState('hit', 0.08);
      this.dogRig.update(dt, 1);
      this.riderRig.update(dt, 1);
      return;
    }

    const isSliding = p.slideTimer > 0 && p.grounded && phase === 'playing';
    this.playerRig.position.set(p.x, p.y, p.z);
    this.playerRig.rotation.set(
      isSliding ? -0.26 : p.grounded ? 0 : Math.max(-0.28, Math.min(0.28, -p.vy * 0.018)),
      0,
      p.laneBank,
    );

    // Subtle crouch squash + springy jump/land volume-preserving squash & stretch
    const baseScaleY = isSliding ? 0.68 : 1.0;
    const nextScaleY =
      this.playerRig.scale.y +
      (baseScaleY + this.squashAmount - this.playerRig.scale.y) * Math.min(1, dt * 18);
    const invXZ = 1 / Math.sqrt(Math.max(0.55, nextScaleY / baseScaleY));
    this.playerRig.scale.set(invXZ, nextScaleY, invXZ);

    const animSpeed =
      phase === 'playing'
        ? Math.max(0.85, (this.engine.getSpeed() / this.engine.config.physics.baseSpeed) * 1.15)
        : 1;

    this.dogRig.playState(p.animState, 0.14);
    this.riderRig.playState(p.animState, 0.14);
    this.dogRig.update(dt, animSpeed);
    this.riderRig.update(dt, animSpeed);
  }

  dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    this.audio.dispose();
    this.alleyPool.dispose();
    this.atmosphere.dispose();
    this.particles.dispose();
    this.textures.dispose();
    this.renderer.dispose();
  }
}
