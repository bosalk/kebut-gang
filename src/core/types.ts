export type LaneIndex = -1 | 0 | 1;

export type GamePhase =
  | 'loading'
  | 'missing_assets'
  | 'menu'
  | 'preview'
  | 'playing'
  | 'paused'
  | 'crashing'
  | 'gameover';

export type ObstacleType =
  | 'gerobak_bakso'
  | 'kardus'
  | 'pot_tanaman'
  | 'polisi_tidur'
  | 'tali_jemuran';

export type ObstacleAction = 'dodge' | 'jump' | 'duck';

export type PickupType = 'pentol' | 'tulang_emas' | 'cabe_rawit';

export type InputAction = 'left' | 'right' | 'jump' | 'duck';

export type PlayerAnimState = 'idle' | 'run' | 'jump' | 'duck' | 'hit';

export interface ObstacleSpec {
  readonly width: number;
  readonly height: number;
  readonly length: number;
  readonly bottomY?: number;
  readonly action: ObstacleAction;
  readonly weight: number;
}

export interface ModelAssetConfig {
  readonly url: string;
  readonly required: boolean;
  readonly label: string;
  readonly targetHeight: number;
  readonly targetLength: number;
  readonly scaleMode: 'height' | 'length';
  readonly facingYawDeg: number;
  readonly riderAnchorBones?: readonly string[];
  readonly riderFallbackOffset?: readonly [number, number, number];
  readonly mountOffset?: readonly [number, number, number];
  readonly animations: {
    readonly idle: readonly string[];
    readonly run: readonly string[];
    readonly jump: readonly string[];
    readonly hit: readonly string[];
    readonly duck?: readonly string[];
  };
}

export interface GameConfig {
  readonly lanes: {
    readonly count: number;
    readonly width: number;
    readonly switchSpeed: number;
    readonly bankAngleRad: number;
  };
  readonly physics: {
    readonly baseSpeed: number;
    readonly maxSpeed: number;
    readonly accelerationPerSecond: number;
    readonly boostSpeedMultiplier: number;
    readonly boostDuration: number;
    readonly gravity: number;
    readonly jumpVelocity: number;
    readonly fastFallVelocity: number;
    readonly slideDuration: number;
    readonly coyoteTime: number;
    readonly inputBufferWindow: number;
    readonly maxDt: number;
    readonly hitstopCrash: number;
    readonly hitstopBash: number;
    readonly ragdollDuration: number;
  };
  readonly player: {
    readonly width: number;
    readonly standHeight: number;
    readonly slideHeight: number;
    readonly length: number;
    readonly hitboxShrink: number;
  };
  readonly obstacles: {
    readonly hitboxShrink: number;
    readonly spawnStartZ: number;
    readonly despawnZ: number;
    readonly minRowGap: number;
    readonly maxRowGap: number;
    readonly speedGapFactor: number;
    readonly doubleBlockChanceBase: number;
    readonly doubleBlockChanceMax: number;
    readonly doubleBlockRampDistance: number;
    readonly types: Record<ObstacleType, ObstacleSpec>;
  };
  readonly pickups: {
    readonly collectRadiusX: number;
    readonly collectRadiusY: number;
    readonly collectRadiusZ: number;
    readonly pentolScore: number;
    readonly tulangScore: number;
    readonly cabeRawitScore: number;
    readonly comboDecaySeconds: number;
    readonly maxCombo: number;
    readonly distanceScorePerMeter: number;
    readonly cabeRawitCooldownSeconds: number;
    readonly cabeRawitChance: number;
    readonly arcHeight: number;
    readonly groundPickupY: number;
  };
  readonly world: {
    readonly segmentLength: number;
    readonly segmentCount: number;
    readonly roadWidth: number;
    readonly sidewalkWidth: number;
    readonly fogNear: number;
    readonly fogFar: number;
    readonly dustCount: number;
  };
  readonly camera: {
    readonly fovBase: number;
    readonly fovBoost: number;
    readonly offsetX: number;
    readonly offsetY: number;
    readonly offsetZ: number;
    readonly lookAtY: number;
    readonly lookAtZ: number;
    readonly followLerp: number;
    readonly rollAmount: number;
    readonly bobAmplitude: number;
    readonly bobFrequency: number;
    readonly shakeDecay: number;
  };
  readonly assets: {
    readonly dog: ModelAssetConfig;
    readonly rider: ModelAssetConfig;
    readonly gerobak: ModelAssetConfig;
  };
  readonly audio: {
    readonly masterVolume: number;
    readonly bgmVolume: number;
    readonly sfxVolume: number;
    readonly files: Record<AudioSfxKey | 'bgm', string>;
  };
  readonly storageKeys: {
    readonly highScore: string;
    readonly muted: string;
  };
}

export type AudioSfxKey =
  | 'jump'
  | 'slide'
  | 'lane'
  | 'pickup'
  | 'boost'
  | 'bash'
  | 'hit'
  | 'gameover';

export interface Aabb3 {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface ObstacleEntity {
  id: number;
  type: ObstacleType;
  lane: LaneIndex;
  x: number;
  z: number;
  width: number;
  height: number;
  length: number;
  bottomY: number;
  variant: number;
  bashed: boolean;
  bashTime: number;
  bashVx: number;
  bashVy: number;
  bashVz: number;
  bashRotX: number;
  bashRotY: number;
  bashRotZ: number;
  bashOffsetX: number;
  bashOffsetY: number;
  bashOffsetZ: number;
  passed: boolean;
}

export interface PickupEntity {
  id: number;
  type: PickupType;
  lane: LaneIndex;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  phaseOffset: number;
}

export interface PlayerState {
  targetLane: LaneIndex;
  x: number;
  y: number;
  z: number;
  vy: number;
  grounded: boolean;
  coyoteTimer: number;
  slideTimer: number;
  laneBank: number;
  runCycle: number;
  animState: PlayerAnimState;
  boostTimer: number;
  invincible: boolean;
  ragdollTime: number;
  ragdollPosX: number;
  ragdollPosY: number;
  ragdollPosZ: number;
  ragdollVx: number;
  ragdollVy: number;
  ragdollVz: number;
  ragdollRotX: number;
  ragdollRotY: number;
  ragdollRotZ: number;
  ragdollAvx: number;
  ragdollAvy: number;
  ragdollAvz: number;
}

export interface AssetItemStatus {
  readonly id: 'dog' | 'rider' | 'gerobak';
  readonly label: string;
  readonly url: string;
  readonly required: boolean;
  readonly loaded: boolean;
  readonly reason: string | null;
  readonly animationsFound: readonly string[];
  readonly anchorBoneFound: string | null;
}

export interface AssetsReport {
  readonly ready: boolean;
  readonly missingRequired: readonly AssetItemStatus[];
  readonly items: readonly AssetItemStatus[];
}

export interface GameSnapshot {
  readonly phase: GamePhase;
  readonly score: number;
  readonly highScore: number;
  readonly isNewBest: boolean;
  readonly distance: number;
  readonly speed: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly comboTimerRatio: number;
  readonly boostRemaining: number;
  readonly boostDuration: number;
  readonly boostRatio: number;
  readonly lastObstacleHit: ObstacleType | null;
  readonly gameOverHeadline: string;
  readonly gameOverMessage: string;
  readonly muted: boolean;
  readonly assetsReport: AssetsReport;
  readonly calloutText: string | null;
  readonly calloutId: number;
}

export type GameEvent =
  | { type: 'lane_change'; direction: -1 | 1 }
  | { type: 'jump' }
  | { type: 'land'; x: number; z: number }
  | { type: 'slide'; x: number; z: number }
  | { type: 'footstep'; x: number; z: number }
  | { type: 'pickup'; pickupType: PickupType; x: number; y: number; z: number; combo: number; points: number }
  | { type: 'boost_start'; duration: number }
  | { type: 'boost_end' }
  | { type: 'obstacle_bash'; obstacleType: ObstacleType; x: number; y: number; z: number }
  | { type: 'crash'; obstacleType: ObstacleType; x: number; y: number; z: number }
  | { type: 'gameover'; obstacleType: ObstacleType | null; score: number; isNewBest: boolean }
  | { type: 'reset' };
