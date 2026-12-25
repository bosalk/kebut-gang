import type { Rng } from './rng';
import type {
  GameConfig,
  LaneIndex,
  ObstacleEntity,
  ObstacleType,
  PickupEntity,
  PickupType,
} from './types';

const ALL_LANES: readonly LaneIndex[] = [-1, 0, 1];

const OBSTACLE_TYPES: readonly ObstacleType[] = [
  'gerobak_bakso',
  'kardus',
  'pot_tanaman',
  'polisi_tidur',
  'tali_jemuran',
];

export interface SpawnWaveResult {
  readonly obstacles: ObstacleEntity[];
  readonly pickups: PickupEntity[];
  readonly nextRowGap: number;
}

export class LaneSafeSpawner {
  private nextObstacleId = 1;
  private nextPickupId = 1;
  private lastSafeLane: LaneIndex = 0;
  private lastCabeRawitTime = -999;

  reset(): void {
    this.nextObstacleId = 1;
    this.nextPickupId = 1;
    this.lastSafeLane = 0;
    this.lastCabeRawitTime = -999;
  }

  private pickObstacleType(config: GameConfig, rng: Rng, allowFullBlock: boolean): ObstacleType {
    const candidates = allowFullBlock
      ? OBSTACLE_TYPES
      : OBSTACLE_TYPES.filter((t) => config.obstacles.types[t].action !== 'dodge');

    let totalWeight = 0;
    for (const type of candidates) {
      totalWeight += config.obstacles.types[type].weight;
    }

    let roll = rng.range(0, totalWeight);
    for (const type of candidates) {
      roll -= config.obstacles.types[type].weight;
      if (roll <= 0) return type;
    }
    return candidates[0] ?? 'kardus';
  }

  private createObstacle(
    type: ObstacleType,
    lane: LaneIndex,
    z: number,
    config: GameConfig,
    rng: Rng,
  ): ObstacleEntity {
    const spec = config.obstacles.types[type];
    const x = lane * config.lanes.width;
    return {
      id: this.nextObstacleId++,
      type,
      lane,
      x,
      z,
      width: spec.width,
      height: spec.height,
      length: spec.length,
      bottomY: spec.bottomY ?? 0,
      variant: rng.int(0, 2),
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
    };
  }

  private createPickup(
    type: PickupType,
    lane: LaneIndex,
    y: number,
    z: number,
    config: GameConfig,
    rng: Rng,
  ): PickupEntity {
    return {
      id: this.nextPickupId++,
      type,
      lane,
      x: lane * config.lanes.width,
      y,
      z,
      collected: false,
      phaseOffset: rng.range(0, Math.PI * 2),
    };
  }

  spawnWave(
    z: number,
    distance: number,
    currentSpeed: number,
    elapsedTime: number,
    config: GameConfig,
    rng: Rng,
  ): SpawnWaveResult {
    const obstacles: ObstacleEntity[] = [];
    const pickups: PickupEntity[] = [];

    // Difficulty ramp smoothly increases chance of 2-lane blocks while ALWAYS keeping >= 1 lane fully clear!
    const ramp = Math.min(1, distance / Math.max(1, config.obstacles.doubleBlockRampDistance));
    const doubleChance =
      config.obstacles.doubleBlockChanceBase +
      (config.obstacles.doubleBlockChanceMax - config.obstacles.doubleBlockChanceBase) * ramp;

    // Pick a guaranteed completely open safe lane reachable from last safe lane
    const reachableLanes = ALL_LANES.filter((lane) => Math.abs(lane - this.lastSafeLane) <= 1);
    const safeLane = rng.pick(reachableLanes);
    const otherLanes = ALL_LANES.filter((lane) => lane !== safeLane);

    // Ensure at least one obstacle spawns per row; sometimes fill BOTH non-safe lanes (never all 3!)
    const blockCount = rng.chance(doubleChance) ? 2 : 1;
    const lanesToBlock =
      blockCount === 2 ? otherLanes : [rng.pick(otherLanes)];

    for (let i = 0; i < lanesToBlock.length; i += 1) {
      const lane = lanesToBlock[i] as LaneIndex;
      // If blocking 2 lanes, avoid placing two massive gerobak carts side-by-side visually too often
      const alreadyHasGerobak = obstacles.some((o) => o.type === 'gerobak_bakso');
      const allowFull = !(blockCount === 2 && alreadyHasGerobak && rng.chance(0.7));
      const type = this.pickObstacleType(config, rng, allowFull);
      obstacles.push(this.createObstacle(type, lane, z, config, rng));
    }

    // Spawn enticing pickup trail along the safe lane OR over jumpable obstacle arc
    const canSpawnCabe =
      elapsedTime - this.lastCabeRawitTime >= config.pickups.cabeRawitCooldownSeconds &&
      distance > 45;

    if (canSpawnCabe && rng.chance(config.pickups.cabeRawitChance)) {
      this.lastCabeRawitTime = elapsedTime;
      pickups.push(
        this.createPickup('cabe_rawit', safeLane, config.pickups.groundPickupY + 0.15, z, config, rng),
      );
      pickups.push(
        this.createPickup('pentol', safeLane, config.pickups.groundPickupY, z + 3.2, config, rng),
      );
      pickups.push(
        this.createPickup('pentol', safeLane, config.pickups.groundPickupY, z - 3.2, config, rng),
      );
    } else {
      const jumpObstacle = obstacles.find((o) => config.obstacles.types[o.type].action === 'jump');
      const duckObstacle = obstacles.find((o) => config.obstacles.types[o.type].action === 'duck');

      if (jumpObstacle && rng.chance(0.45)) {
        // Risk-reward pentol/tulang arc teaching player to jump!
        const arcType: PickupType = rng.chance(0.3) ? 'tulang_emas' : 'pentol';
        pickups.push(
          this.createPickup(
            'pentol',
            jumpObstacle.lane,
            config.pickups.groundPickupY,
            z + 2.8,
            config,
            rng,
          ),
        );
        pickups.push(
          this.createPickup(
            arcType,
            jumpObstacle.lane,
            config.pickups.arcHeight + 0.45,
            z,
            config,
            rng,
          ),
        );
        pickups.push(
          this.createPickup(
            'pentol',
            jumpObstacle.lane,
            config.pickups.groundPickupY,
            z - 2.8,
            config,
            rng,
          ),
        );
      } else if (duckObstacle && rng.chance(0.4)) {
        // Low trail under clothesline teaching player to duck!
        for (let k = -1; k <= 1; k += 1) {
          pickups.push(
            this.createPickup('pentol', duckObstacle.lane, 0.56, z + k * 2.1, config, rng),
          );
        }
      } else if (rng.chance(0.82)) {
        const count = rng.int(2, 4);
        const leadType: PickupType = rng.chance(0.28) ? 'tulang_emas' : 'pentol';
        for (let k = 0; k < count; k += 1) {
          const pz = z + 2.2 - k * 2.3;
          pickups.push(
            this.createPickup(
              k === count - 1 ? leadType : 'pentol',
              safeLane,
              config.pickups.groundPickupY,
              pz,
              config,
              rng,
            ),
          );
        }
      }
    }

    this.lastSafeLane = safeLane;

    // Speed-scaled row spacing so even at max speed every sequence remains fair and readable
    const minGap = config.obstacles.minRowGap + currentSpeed * config.obstacles.speedGapFactor * 0.65;
    const maxGap = config.obstacles.maxRowGap + currentSpeed * config.obstacles.speedGapFactor;
    const nextRowGap = rng.range(minGap, maxGap);

    return { obstacles, pickups, nextRowGap };
  }
}
