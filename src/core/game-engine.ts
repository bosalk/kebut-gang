import { buildObstacleHitbox, buildPlayerHitbox, intersectsAabb, intersectsPickup } from './collision.ts';
import { InputBuffer } from './input-buffer.ts';
import { getComboCallout, pickCrashCopy } from './messages.ts';
import { createDefaultRng, type Rng } from './rng.ts';
import { LaneSafeSpawner } from './spawner.ts';
import { loadHighScore, loadMuted, saveHighScore, saveMuted } from './storage.ts';
import type {
  AssetsReport,
  GameConfig,
  GameEvent,
  GamePhase,
  GameSnapshot,
  InputAction,
  LaneIndex,
  ObstacleEntity,
  ObstacleType,
  PickupEntity,
  PlayerState,
} from './types';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function approach(current: number, target: number, maxDelta: number): number {
  if (current < target) return Math.min(target, current + maxDelta);
  if (current > target) return Math.max(target, current - maxDelta);
  return target;
}

export class GameEngine {
  readonly config: GameConfig;
  private readonly rng: Rng;
  private readonly spawner = new LaneSafeSpawner();
  private readonly inputBuffer: InputBuffer;
  private readonly listeners = new Set<(event: GameEvent) => void>();

  private phase: GamePhase = 'loading';
  private assetsReport: AssetsReport = {
    ready: false,
    missingRequired: [],
    items: [],
  };

  private highScore: number;
  private isNewBest = false;
  private muted: boolean;

  private scoreFloat = 0;
  private distance = 0;
  private speed: number;
  private elapsedRunTime = 0;
  private combo = 0;
  private maxCombo = 0;
  private comboTimer = 0;
  private hitstopTimer = 0;
  private nextSpawnZ: number;
  private lastFootstepPhase = 0;
  private lastObstacleHit: ObstacleType | null = null;
  private gameOverHeadline = '';
  private gameOverMessage = '';
  private calloutText: string | null = null;
  private calloutTimer = 0;
  private calloutId = 0;

  readonly player: PlayerState;
  readonly obstacles: ObstacleEntity[] = [];
  readonly pickups: PickupEntity[] = [];

  constructor(config: GameConfig, rng: Rng = createDefaultRng()) {
    this.config = config;
    this.rng = rng;
    this.inputBuffer = new InputBuffer(config.physics.inputBufferWindow);
    this.highScore = loadHighScore(config);
    this.muted = loadMuted(config);
    this.speed = config.physics.baseSpeed;
    this.nextSpawnZ = config.obstacles.spawnStartZ;
    this.player = this.createInitialPlayer();
  }

  private createInitialPlayer(): PlayerState {
    return {
      targetLane: 0,
      x: 0,
      y: 0,
      z: 0,
      vy: 0,
      grounded: true,
      coyoteTimer: this.config.physics.coyoteTime,
      slideTimer: 0,
      laneBank: 0,
      runCycle: 0,
      animState: 'idle',
      boostTimer: 0,
      invincible: false,
      ragdollTime: 0,
      ragdollPosX: 0,
      ragdollPosY: 0,
      ragdollPosZ: 0,
      ragdollVx: 0,
      ragdollVy: 0,
      ragdollVz: 0,
      ragdollRotX: 0,
      ragdollRotY: 0,
      ragdollRotZ: 0,
      ragdollAvx: 0,
      ragdollAvy: 0,
      ragdollAvz: 0,
    };
  }

  onEvent(listener: (event: GameEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: GameEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  setAssetsReport(report: AssetsReport): void {
    this.assetsReport = report;
    if (this.phase === 'loading' || this.phase === 'missing_assets' || this.phase === 'menu' || this.phase === 'preview') {
      this.phase = report.ready ? 'menu' : 'missing_assets';
    }
  }

  setPreviewMode(enabled: boolean): void {
    if (this.phase === 'playing' || this.phase === 'crashing' || this.phase === 'paused') return;
    if (enabled) {
      this.phase = 'preview';
    } else {
      this.phase = this.assetsReport.ready ? 'menu' : 'missing_assets';
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    saveMuted(this.config, this.muted);
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    saveMuted(this.config, this.muted);
  }

  getPhase(): GamePhase {
    return this.phase;
  }

  getSpeed(): number {
    return this.speed;
  }

  getDistance(): number {
    return this.distance;
  }

  canStart(): boolean {
    return this.assetsReport.ready;
  }

  startRun(): boolean {
    if (!this.assetsReport.ready) {
      this.phase = 'missing_assets';
      return false;
    }
    this.resetWorldState();
    this.phase = 'playing';
    this.player.animState = 'run';
    this.emit({ type: 'reset' });
    return true;
  }

  pause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
    }
  }

  resume(): void {
    if (this.phase === 'paused') {
      this.phase = 'playing';
    }
  }

  returnToMenu(): void {
    this.resetWorldState();
    this.phase = this.assetsReport.ready ? 'menu' : 'missing_assets';
    this.emit({ type: 'reset' });
  }

  private resetWorldState(): void {
    this.spawner.reset();
    this.inputBuffer.clear();
    this.obstacles.length = 0;
    this.pickups.length = 0;

    this.scoreFloat = 0;
    this.distance = 0;
    this.speed = this.config.physics.baseSpeed;
    this.elapsedRunTime = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.hitstopTimer = 0;
    this.lastFootstepPhase = 0;
    this.isNewBest = false;
    this.lastObstacleHit = null;
    this.gameOverHeadline = '';
    this.gameOverMessage = '';
    this.calloutText = null;
    this.calloutTimer = 0;

    const fresh = this.createInitialPlayer();
    Object.assign(this.player, fresh);

    // Pre-populate a fair opening runway so player sees action right away
    let cursorZ = -48;
    for (let i = 0; i < 4; i += 1) {
      const wave = this.spawner.spawnWave(cursorZ, 0, this.speed, 0, this.config, this.rng);
      this.obstacles.push(...wave.obstacles);
      this.pickups.push(...wave.pickups);
      cursorZ -= wave.nextRowGap;
    }
    this.nextSpawnZ = cursorZ;
  }

  queueInput(action: InputAction): void {
    if (this.phase !== 'playing') return;
    this.inputBuffer.push(action);
  }

  update(rawDt: number): void {
    const dt = clamp(rawDt, 0, this.config.physics.maxDt);

    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) {
        this.calloutText = null;
      }
    }

    if (this.phase === 'paused' || this.phase === 'gameover') {
      return;
    }

    if (this.phase === 'loading' || this.phase === 'missing_assets' || this.phase === 'menu' || this.phase === 'preview') {
      this.player.animState = 'idle';
      this.player.runCycle += dt * 2.2;
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    if (this.phase === 'crashing') {
      this.updateRagdoll(dt);
      this.updateBashedObstacles(dt);
      return;
    }

    // Active playing state
    this.elapsedRunTime += dt;
    this.inputBuffer.tick(dt);
    this.consumeBufferedInputs();

    // Update Cabe Rawit boost
    const wasBoosting = this.player.boostTimer > 0;
    if (this.player.boostTimer > 0) {
      this.player.boostTimer = Math.max(0, this.player.boostTimer - dt);
      this.player.invincible = true;
      if (this.player.boostTimer === 0 && wasBoosting) {
        this.player.invincible = false;
        this.emit({ type: 'boost_end' });
      }
    } else {
      this.player.invincible = false;
    }

    // Smooth speed progression + boost surge
    const baseTargetSpeed = Math.min(
      this.config.physics.maxSpeed,
      this.config.physics.baseSpeed + this.elapsedRunTime * this.config.physics.accelerationPerSecond,
    );
    const desiredSpeed =
      this.player.boostTimer > 0
        ? baseTargetSpeed * this.config.physics.boostSpeedMultiplier
        : baseTargetSpeed;
    this.speed += (desiredSpeed - this.speed) * Math.min(1, dt * 6.5);

    const forwardStep = this.speed * dt;
    this.distance += forwardStep;
    this.scoreFloat += forwardStep * this.config.pickups.distanceScorePerMeter;

    // Combo decay timer
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
      }
    }

    // Player horizontal movement & tilt banking
    const targetX = this.player.targetLane * this.config.lanes.width;
    const prevX = this.player.x;
    const laneDelta = targetX - this.player.x;
    this.player.x += laneDelta * Math.min(1, dt * this.config.lanes.switchSpeed);
    if (Math.abs(targetX - this.player.x) < 0.004) {
      this.player.x = targetX;
    }
    const lateralVel = dt > 0 ? (this.player.x - prevX) / dt : 0;
    const desiredBank = clamp(-lateralVel * 0.018, -this.config.lanes.bankAngleRad, this.config.lanes.bankAngleRad);
    this.player.laneBank += (desiredBank - this.player.laneBank) * Math.min(1, dt * 12);

    // Vertical physics (jump, gravity, coyote time, slide)
    if (this.player.slideTimer > 0) {
      this.player.slideTimer = Math.max(0, this.player.slideTimer - dt);
    }

    if (this.player.grounded) {
      this.player.coyoteTimer = this.config.physics.coyoteTime;
      this.player.vy = 0;
    } else {
      this.player.coyoteTimer = Math.max(0, this.player.coyoteTimer - dt);
      this.player.vy -= this.config.physics.gravity * dt;
      this.player.y += this.player.vy * dt;
      if (this.player.y <= 0) {
        this.player.y = 0;
        this.player.vy = 0;
        this.player.grounded = true;
        this.player.coyoteTimer = this.config.physics.coyoteTime;
        this.emit({ type: 'land', x: this.player.x, z: this.player.z });
      }
    }

    // Stride animation cycle & footstep dust triggers
    const speedFactor = this.speed / this.config.physics.baseSpeed;
    this.player.runCycle += dt * this.config.camera.bobFrequency * speedFactor;
    if (this.player.grounded && this.player.slideTimer <= 0) {
      const strideHalf = Math.floor(this.player.runCycle / Math.PI);
      if (strideHalf !== this.lastFootstepPhase) {
        this.lastFootstepPhase = strideHalf;
        this.emit({ type: 'footstep', x: this.player.x, z: this.player.z });
      }
    }

    // Choose logical animation state
    if (!this.player.grounded) {
      this.player.animState = 'jump';
    } else if (this.player.slideTimer > 0) {
      this.player.animState = 'duck';
    } else {
      this.player.animState = 'run';
    }

    // Advance world entities toward camera (+Z)
    this.nextSpawnZ += forwardStep;
    while (this.nextSpawnZ >= this.config.obstacles.spawnStartZ) {
      const wave = this.spawner.spawnWave(
        this.nextSpawnZ,
        this.distance,
        this.speed,
        this.elapsedRunTime,
        this.config,
        this.rng,
      );
      this.obstacles.push(...wave.obstacles);
      this.pickups.push(...wave.pickups);
      this.nextSpawnZ -= wave.nextRowGap;
    }

    const playerBox = buildPlayerHitbox(this.player, this.config);

    // Move obstacles & check collisions
    for (let i = this.obstacles.length - 1; i >= 0; i -= 1) {
      const obs = this.obstacles[i];
      if (!obs) continue;

      if (obs.bashed) {
        this.advanceBashedObstacle(obs, dt);
        obs.z += forwardStep * 0.25;
      } else {
        obs.z += forwardStep;
        if (!obs.passed && obs.z > this.player.z + obs.length * 0.6) {
          obs.passed = true;
        }
        const obsBox = buildObstacleHitbox(obs, this.config);
        if (intersectsAabb(playerBox, obsBox)) {
          if (this.player.invincible) {
            this.bashObstacle(obs);
          } else {
            this.triggerCrash(obs);
            return;
          }
        }
      }

      if (obs.z > this.config.obstacles.despawnZ || obs.bashTime > 2.2) {
        this.obstacles.splice(i, 1);
      }
    }

    // Move pickups & check collection
    for (let i = this.pickups.length - 1; i >= 0; i -= 1) {
      const p = this.pickups[i];
      if (!p) continue;
      p.z += forwardStep;
      p.phaseOffset += dt * 3.8;

      if (!p.collected && intersectsPickup(this.player, p, this.config)) {
        this.collectPickup(p);
      }

      if (p.collected || p.z > this.config.obstacles.despawnZ) {
        this.pickups.splice(i, 1);
      }
    }
  }

  private consumeBufferedInputs(): void {
    // Lane switch takes immediate effect
    if (this.inputBuffer.consume('left')) {
      const next = Math.max(-1, this.player.targetLane - 1) as LaneIndex;
      if (next !== this.player.targetLane) {
        this.player.targetLane = next;
        this.emit({ type: 'lane_change', direction: -1 });
      }
    } else if (this.inputBuffer.consume('right')) {
      const next = Math.min(1, this.player.targetLane + 1) as LaneIndex;
      if (next !== this.player.targetLane) {
        this.player.targetLane = next;
        this.emit({ type: 'lane_change', direction: 1 });
      }
    }

    // Jump (supports coyote time + canceling slide)
    if (this.player.grounded || this.player.coyoteTimer > 0) {
      if (this.inputBuffer.consume('jump')) {
        this.player.grounded = false;
        this.player.coyoteTimer = 0;
        this.player.slideTimer = 0;
        this.player.vy = this.config.physics.jumpVelocity;
        this.player.animState = 'jump';
        this.emit({ type: 'jump' });
      }
    }

    // Duck / slide (if airborne, fast-fall slam right into slide!)
    if (this.inputBuffer.consume('duck')) {
      if (this.player.grounded) {
        this.player.slideTimer = this.config.physics.slideDuration;
        this.player.animState = 'duck';
        this.emit({ type: 'slide', x: this.player.x, z: this.player.z });
      } else {
        this.player.vy = Math.min(this.player.vy, -this.config.physics.fastFallVelocity);
        this.player.slideTimer = this.config.physics.slideDuration;
      }
    }
  }

  private collectPickup(p: PickupEntity): void {
    p.collected = true;
    this.combo = Math.min(this.config.pickups.maxCombo, this.combo + 1);
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.comboTimer = this.config.pickups.comboDecaySeconds;

    const base =
      p.type === 'cabe_rawit'
        ? this.config.pickups.cabeRawitScore
        : p.type === 'tulang_emas'
          ? this.config.pickups.tulangScore
          : this.config.pickups.pentolScore;
    const multiplier = 1 + (this.combo - 1) * 0.25;
    const points = Math.round(base * multiplier);
    this.scoreFloat += points;

    const callout = getComboCallout(this.combo);
    if (callout) {
      this.showCallout(`${callout} x${this.combo}`, 1.25);
    }

    if (p.type === 'cabe_rawit') {
      this.player.boostTimer = this.config.physics.boostDuration;
      this.player.invincible = true;
      this.showCallout('CABE RAWIT! NGEBUT!', 1.5);
      this.emit({ type: 'boost_start', duration: this.config.physics.boostDuration });
    }

    this.emit({
      type: 'pickup',
      pickupType: p.type,
      x: p.x,
      y: p.y,
      z: p.z,
      combo: this.combo,
      points,
    });
  }

  private bashObstacle(obs: ObstacleEntity): void {
    obs.bashed = true;
    obs.bashTime = 0;
    const sideDir = obs.x >= this.player.x ? 1 : -1;
    obs.bashVx = sideDir * this.rng.range(9, 14);
    obs.bashVy = this.rng.range(11, 16);
    obs.bashVz = -this.rng.range(14, 22);
    obs.bashRotX = 0;
    obs.bashRotY = 0;
    obs.bashRotZ = 0;
    this.scoreFloat += 60;
    this.hitstopTimer = this.config.physics.hitstopBash;
    this.showCallout('MENTALIN! +60', 0.9);
    this.emit({
      type: 'obstacle_bash',
      obstacleType: obs.type,
      x: obs.x,
      y: obs.bottomY + obs.height * 0.5,
      z: obs.z,
    });
  }

  private advanceBashedObstacle(obs: ObstacleEntity, dt: number): void {
    obs.bashTime += dt;
    obs.bashVy -= 34 * dt;
    obs.bashOffsetX += obs.bashVx * dt;
    obs.bashOffsetY += obs.bashVy * dt;
    obs.bashOffsetZ += obs.bashVz * dt;
    obs.bashRotX += 6.5 * dt;
    obs.bashRotY += 8.2 * dt;
    obs.bashRotZ += (obs.bashVx >= 0 ? -7.5 : 7.5) * dt;
  }

  private updateBashedObstacles(dt: number): void {
    for (const obs of this.obstacles) {
      if (obs.bashed) {
        this.advanceBashedObstacle(obs, dt);
      }
    }
  }

  private triggerCrash(obs: ObstacleEntity): void {
    this.phase = 'crashing';
    this.lastObstacleHit = obs.type;
    this.hitstopTimer = this.config.physics.hitstopCrash;
    this.player.animState = 'hit';
    this.player.boostTimer = 0;
    this.player.invincible = false;

    const sidePush = this.player.x === obs.x ? (this.rng.chance(0.5) ? 1 : -1) : Math.sign(this.player.x - obs.x);
    this.player.ragdollTime = 0;
    this.player.ragdollPosX = 0;
    this.player.ragdollPosY = 0;
    this.player.ragdollPosZ = 0;
    this.player.ragdollVx = sidePush * this.rng.range(2.2, 4.2);
    this.player.ragdollVy = this.rng.range(7.2, 9.6);
    this.player.ragdollVz = this.rng.range(4.2, 6.2);
    this.player.ragdollRotX = 0;
    this.player.ragdollRotY = 0;
    this.player.ragdollRotZ = 0;
    this.player.ragdollAvx = -this.rng.range(5.2, 7.6);
    this.player.ragdollAvy = sidePush * this.rng.range(3.0, 5.2);
    this.player.ragdollAvz = sidePush * this.rng.range(3.5, 6.0);

    const copy = pickCrashCopy(obs.type, this.rng);
    this.gameOverHeadline = copy.headline;
    this.gameOverMessage = copy.message;

    const finalScore = Math.floor(this.scoreFloat);
    if (finalScore > this.highScore) {
      this.highScore = finalScore;
      this.isNewBest = true;
      saveHighScore(this.config, finalScore);
    }

    this.emit({ type: 'crash', obstacleType: obs.type, x: this.player.x, y: this.player.y + 1, z: this.player.z });
  }

  private updateRagdoll(dt: number): void {
    this.player.ragdollTime += dt;
    this.player.ragdollVy -= 26 * dt;
    this.player.ragdollPosX += this.player.ragdollVx * dt;
    this.player.ragdollPosY += this.player.ragdollVy * dt;
    this.player.ragdollPosZ += this.player.ragdollVz * dt;

    // Bounce once off the alley paving
    if (this.player.ragdollPosY < -this.player.y) {
      this.player.ragdollPosY = -this.player.y;
      if (Math.abs(this.player.ragdollVy) > 2.2) {
        this.player.ragdollVy = -this.player.ragdollVy * 0.42;
        this.player.ragdollVx *= 0.68;
        this.player.ragdollVz *= 0.65;
        this.player.ragdollAvx *= 0.58;
        this.player.ragdollAvy *= 0.58;
        this.player.ragdollAvz *= 0.58;
      } else {
        this.player.ragdollVy = 0;
        this.player.ragdollVx = approach(this.player.ragdollVx, 0, 8 * dt);
        this.player.ragdollVz = approach(this.player.ragdollVz, 0, 8 * dt);
        this.player.ragdollAvx = approach(this.player.ragdollAvx, 0, 9 * dt);
        this.player.ragdollAvy = approach(this.player.ragdollAvy, 0, 9 * dt);
        this.player.ragdollAvz = approach(this.player.ragdollAvz, 0, 9 * dt);
      }
    }

    this.player.ragdollRotX += this.player.ragdollAvx * dt;
    this.player.ragdollRotY += this.player.ragdollAvy * dt;
    this.player.ragdollRotZ += this.player.ragdollAvz * dt;

    if (this.player.ragdollTime >= this.config.physics.ragdollDuration) {
      this.phase = 'gameover';
      this.emit({
        type: 'gameover',
        obstacleType: this.lastObstacleHit,
        score: Math.floor(this.scoreFloat),
        isNewBest: this.isNewBest,
      });
    }
  }

  private showCallout(text: string, duration: number): void {
    this.calloutText = text;
    this.calloutTimer = duration;
    this.calloutId += 1;
  }

  getSnapshot(): GameSnapshot {
    const boostDuration = this.config.physics.boostDuration;
    return {
      phase: this.phase,
      score: Math.floor(this.scoreFloat),
      highScore: this.highScore,
      isNewBest: this.isNewBest,
      distance: Math.floor(this.distance),
      speed: this.speed,
      combo: this.combo,
      maxCombo: this.maxCombo,
      comboTimerRatio:
        this.combo > 0
          ? clamp(this.comboTimer / this.config.pickups.comboDecaySeconds, 0, 1)
          : 0,
      boostRemaining: this.player.boostTimer,
      boostDuration,
      boostRatio: boostDuration > 0 ? clamp(this.player.boostTimer / boostDuration, 0, 1) : 0,
      lastObstacleHit: this.lastObstacleHit,
      gameOverHeadline: this.gameOverHeadline,
      gameOverMessage: this.gameOverMessage,
      muted: this.muted,
      assetsReport: this.assetsReport,
      calloutText: this.calloutText,
      calloutId: this.calloutId,
    };
  }
}
