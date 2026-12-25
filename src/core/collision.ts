import type { Aabb3, GameConfig, ObstacleEntity, PickupEntity, PlayerState } from './types';

export function buildPlayerHitbox(player: PlayerState, config: GameConfig): Aabb3 {
  const shrink = config.player.hitboxShrink;
  const isSliding = player.slideTimer > 0 && player.grounded;
  const rawHeight = isSliding ? config.player.slideHeight : config.player.standHeight;
  const halfW = (config.player.width * shrink) * 0.5;
  const halfL = (config.player.length * shrink) * 0.5;
  const height = rawHeight * (isSliding ? 0.9 : shrink + 0.08);
  const bottomLift = player.grounded ? 0.02 : 0.1;

  return {
    minX: player.x - halfW,
    maxX: player.x + halfW,
    minY: player.y + bottomLift,
    maxY: player.y + height,
    minZ: player.z - halfL,
    maxZ: player.z + halfL,
  };
}

export function buildObstacleHitbox(obstacle: ObstacleEntity, config: GameConfig): Aabb3 {
  const shrink = config.obstacles.hitboxShrink;
  const halfW = (obstacle.width * shrink) * 0.5;
  const halfL = (obstacle.length * shrink) * 0.5;
  const effectiveHeight = obstacle.height * shrink;
  const yCenter = obstacle.bottomY + obstacle.height * 0.5;
  const minY = obstacle.type === 'tali_jemuran' ? obstacle.bottomY + 0.06 : obstacle.bottomY;
  const maxY =
    obstacle.type === 'tali_jemuran'
      ? obstacle.bottomY + obstacle.height
      : Math.max(minY + 0.2, yCenter + effectiveHeight * 0.5);

  return {
    minX: obstacle.x - halfW,
    maxX: obstacle.x + halfW,
    minY,
    maxY,
    minZ: obstacle.z - halfL,
    maxZ: obstacle.z + halfL,
  };
}

export function intersectsAabb(a: Aabb3, b: Aabb3): boolean {
  return (
    a.minX < b.maxX &&
    a.maxX > b.minX &&
    a.minY < b.maxY &&
    a.maxY > b.minY &&
    a.minZ < b.maxZ &&
    a.maxZ > b.minZ
  );
}

export function intersectsPickup(player: PlayerState, pickup: PickupEntity, config: GameConfig): boolean {
  if (pickup.collected) return false;
  const isSliding = player.slideTimer > 0 && player.grounded;
  const playerHeight = isSliding ? config.player.slideHeight : config.player.standHeight;
  const playerCenterY = player.y + playerHeight * 0.5;
  const boostMagnet = player.boostTimer > 0 ? 1.45 : 1.0;

  const dx = Math.abs(player.x - pickup.x);
  const dy = Math.abs(playerCenterY - pickup.y);
  const dz = Math.abs(player.z - pickup.z);

  return (
    dx <= config.pickups.collectRadiusX * boostMagnet &&
    dy <= config.pickups.collectRadiusY * (isSliding ? 1.15 : 1.0) &&
    dz <= config.pickups.collectRadiusZ
  );
}
