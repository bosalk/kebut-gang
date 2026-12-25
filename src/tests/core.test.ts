import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildObstacleHitbox, buildPlayerHitbox, intersectsAabb } from '../core/collision.ts';
import { GameEngine } from '../core/game-engine.ts';
import { classifySwipe } from '../core/input-buffer.ts';
import { createSeededRng } from '../core/rng.ts';
import { LaneSafeSpawner } from '../core/spawner.ts';
import type { AssetsReport, GameConfig } from '../core/types.ts';

const config: GameConfig = JSON.parse(
  readFileSync(new URL('../config/game-config.json', import.meta.url), 'utf8'),
) as GameConfig;

const mockReadyAssets: AssetsReport = {
  ready: true,
  missingRequired: [],
  items: [],
};

test('LaneSafeSpawner always leaves at least 1 completely open lane across 400 waves', () => {
  const spawner = new LaneSafeSpawner();
  const rng = createSeededRng(20261225);
  for (let i = 0; i < 400; i += 1) {
    const wave = spawner.spawnWave(-80, i * 18, 22 + (i % 10), i * 1.1, config, rng);
    const blockedLanes = new Set(wave.obstacles.map((o) => o.lane));
    assert.ok(blockedLanes.size >= 1, 'Expected at least 1 obstacle per wave');
    assert.ok(blockedLanes.size <= 2, `Row ${i} blocked all 3 lanes!`);
  }
});

test('Hitboxes are shrunk 15-20% relative to visual dimensions', () => {
  const engine = new GameEngine(config, createSeededRng(42));
  const playerBox = buildPlayerHitbox(engine.player, config);
  const playerWidth = playerBox.maxX - playerBox.minX;
  assert.ok(
    playerWidth < config.player.width * 0.86 && playerWidth > config.player.width * 0.78,
    `Unexpected player hitbox width ${playerWidth}`,
  );

  const gerobak = config.obstacles.types.gerobak_bakso;
  const obsBox = buildObstacleHitbox(
    {
      id: 1,
      type: 'gerobak_bakso',
      lane: 0,
      x: 0,
      z: 0,
      width: gerobak.width,
      height: gerobak.height,
      length: gerobak.length,
      bottomY: 0,
      variant: 0,
      bashed: false,
      bashTime: 0,
      bashVx: 0,
      bashVy: 0,
      bashVz: 0,
      bashRotX: 0,
      bashRotY: 0,
      bashRotZ: 0,
      bashOffsetX: 0,
      bashOffsetY: 0,
      bashOffsetZ: 0,
      passed: false,
    },
    config,
  );
  const obsWidth = obsBox.maxX - obsBox.minX;
  assert.ok(
    obsWidth < gerobak.width * 0.86 && obsWidth > gerobak.width * 0.78,
    `Unexpected gerobak hitbox width ${obsWidth}`,
  );
});

test('Ducking player clears tali_jemuran safely while standing collides', () => {
  const engine = new GameEngine(config, createSeededRng(7));
  const jemuran = config.obstacles.types.tali_jemuran;
  const obsBox = buildObstacleHitbox(
    {
      id: 2,
      type: 'tali_jemuran',
      lane: 0,
      x: 0,
      z: 0,
      width: jemuran.width,
      height: jemuran.height,
      length: jemuran.length,
      bottomY: jemuran.bottomY ?? 1.18,
      variant: 0,
      bashed: false,
      bashTime: 0,
      bashVx: 0,
      bashVy: 0,
      bashVz: 0,
      bashRotX: 0,
      bashRotY: 0,
      bashRotZ: 0,
      bashOffsetX: 0,
      bashOffsetY: 0,
      bashOffsetZ: 0,
      passed: false,
    },
    config,
  );

  engine.player.slideTimer = 0;
  assert.equal(intersectsAabb(buildPlayerHitbox(engine.player, config), obsBox), true);

  engine.player.slideTimer = 0.5;
  assert.equal(intersectsAabb(buildPlayerHitbox(engine.player, config), obsBox), false);
});

test('GameEngine gates start when required GLB assets are missing', () => {
  const engine = new GameEngine(config, createSeededRng(99));
  engine.setAssetsReport({
    ready: false,
    missingRequired: [
      {
        id: 'dog',
        label: 'Anjing Kampung Raksasa',
        url: './assets/models/dog.glb',
        required: true,
        loaded: false,
        reason: '404 Not Found',
        animationsFound: [],
        anchorBoneFound: null,
      },
    ],
    items: [],
  });
  assert.equal(engine.startRun(), false);
  assert.equal(engine.getPhase(), 'missing_assets');

  engine.setAssetsReport(mockReadyAssets);
  assert.equal(engine.startRun(), true);
  assert.equal(engine.getPhase(), 'playing');
});

test('GameEngine clamps huge dt spikes and classifies swipes accurately', () => {
  const engine = new GameEngine(config, createSeededRng(123));
  engine.setAssetsReport(mockReadyAssets);
  engine.startRun();
  engine.update(10.0); // huge tab-switch spike
  const maxStep = config.physics.baseSpeed * config.physics.maxDt * 1.5;
  assert.ok(engine.getDistance() <= maxStep, `Expected clamped distance, got ${engine.getDistance()}`);

  assert.equal(classifySwipe(80, 10), 'right');
  assert.equal(classifySwipe(-80, 10), 'left');
  assert.equal(classifySwipe(10, -80), 'jump');
  assert.equal(classifySwipe(10, 80), 'duck');
  assert.equal(classifySwipe(5, 5), null);
});
