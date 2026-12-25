import * as THREE from 'three';
import type { GameConfig, GamePhase, PlayerState } from '../core/types';

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  private readonly config: GameConfig;
  private shakeIntensity = 0;
  private currentX = 0;
  private currentY = 4.2;
  private currentZ = 8.2;
  private currentRoll = 0;
  private previewTime = 0;

  constructor(config: GameConfig, aspect: number) {
    this.config = config;
    this.camera = new THREE.PerspectiveCamera(config.camera.fovBase, aspect, 0.1, 260);
    this.camera.position.set(0, config.camera.offsetY, config.camera.offsetZ);
  }

  addShake(amount: number): void {
    this.shakeIntensity = Math.min(1.4, Math.max(this.shakeIntensity, amount));
  }

  resize(width: number, height: number): void {
    if (height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  update(dt: number, phase: GamePhase, player: PlayerState): void {
    const c = this.config.camera;
    this.shakeIntensity = Math.max(0, this.shakeIntensity - c.shakeDecay * dt);

    if (phase === 'menu' || phase === 'missing_assets' || phase === 'loading' || phase === 'preview') {
      this.previewTime += dt;
      const sway = phase === 'preview' ? 2.4 : 1.0;
      const targetX = Math.sin(this.previewTime * 0.45) * sway;
      const targetY = phase === 'preview' ? 2.85 + Math.sin(this.previewTime * 0.7) * 0.35 : 3.05;
      const targetZ = phase === 'preview' ? 5.8 : 6.7;

      this.currentX += (targetX - this.currentX) * Math.min(1, dt * 3.5);
      this.currentY += (targetY - this.currentY) * Math.min(1, dt * 3.5);
      this.currentZ += (targetZ - this.currentZ) * Math.min(1, dt * 3.5);

      this.camera.position.set(this.currentX, this.currentY, this.currentZ);
      this.camera.lookAt(targetX * 0.2, 1.9, -18);
      this.camera.fov += (c.fovBase - this.camera.fov) * Math.min(1, dt * 5);
      this.camera.updateProjectionMatrix();
      return;
    }

    const boostActive = player.boostTimer > 0;
    const targetFov = boostActive ? c.fovBoost : c.fovBase;
    if (Math.abs(targetFov - this.camera.fov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6.5);
      this.camera.updateProjectionMatrix();
    }

    const runningBob =
      phase === 'playing' && player.grounded && player.slideTimer <= 0
        ? Math.sin(player.runCycle * 2) * c.bobAmplitude * (boostActive ? 1.45 : 1.0)
        : 0;
    const slideDrop = player.slideTimer > 0 && player.grounded ? -0.45 : 0;

    const targetX = player.x * 0.72 + c.offsetX;
    const targetY = Math.max(2.6, player.y * 0.48 + c.offsetY + runningBob + slideDrop);
    const targetZ = c.offsetZ + (boostActive ? 0.65 : 0);

    const lerp = Math.min(1, dt * c.followLerp);
    this.currentX += (targetX - this.currentX) * lerp;
    this.currentY += (targetY - this.currentY) * lerp;
    this.currentZ += (targetZ - this.currentZ) * lerp;

    const shakeX = (Math.random() - 0.5) * this.shakeIntensity * 0.85;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.7;

    this.camera.position.set(this.currentX + shakeX, this.currentY + shakeY, this.currentZ);
    this.camera.lookAt(
      player.x * 0.45 + shakeX * 0.25,
      c.lookAtY + player.y * 0.35 + slideDrop * 0.4,
      c.lookAtZ,
    );

    const desiredRoll = player.laneBank * (c.rollAmount / Math.max(0.01, this.config.lanes.bankAngleRad));
    this.currentRoll += (desiredRoll - this.currentRoll) * Math.min(1, dt * 10);
    this.camera.rotation.z += this.currentRoll;
  }

  reset(): void {
    this.shakeIntensity = 0;
    this.currentX = 0;
    this.currentY = this.config.camera.offsetY;
    this.currentZ = this.config.camera.offsetZ;
    this.currentRoll = 0;
    this.camera.fov = this.config.camera.fovBase;
    this.camera.updateProjectionMatrix();
  }
}
