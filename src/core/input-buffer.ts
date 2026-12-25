import type { InputAction } from './types';

interface BufferedInput {
  action: InputAction;
  remaining: number;
}

export class InputBuffer {
  private readonly items: BufferedInput[] = [];
  private readonly windowSeconds: number;

  constructor(windowSeconds: number) {
    this.windowSeconds = Math.max(0.02, windowSeconds);
  }

  push(action: InputAction): void {
    // Refresh same action instead of stacking duplicates
    const existing = this.items.find((entry) => entry.action === action);
    if (existing) {
      existing.remaining = this.windowSeconds;
      return;
    }
    this.items.push({ action, remaining: this.windowSeconds });
  }

  tick(dt: number): void {
    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const item = this.items[i];
      if (!item) continue;
      item.remaining -= dt;
      if (item.remaining <= 0) {
        this.items.splice(i, 1);
      }
    }
  }

  consume(action: InputAction): boolean {
    const idx = this.items.findIndex((entry) => entry.action === action);
    if (idx === -1) return false;
    this.items.splice(idx, 1);
    return true;
  }

  consumeFirst(actions: readonly InputAction[]): InputAction | null {
    for (let i = 0; i < this.items.length; i += 1) {
      const item = this.items[i];
      if (!item) continue;
      if (actions.includes(item.action)) {
        this.items.splice(i, 1);
        return item.action;
      }
    }
    return null;
  }

  clear(): void {
    this.items.length = 0;
  }
}

export function classifySwipe(
  dx: number,
  dy: number,
  minDistancePx = 28,
): InputAction | null {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (Math.max(absX, absY) < minDistancePx) return null;

  if (absX > absY) {
    return dx > 0 ? 'right' : 'left';
  }
  return dy > 0 ? 'duck' : 'jump';
}
