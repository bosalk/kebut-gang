import type { GameConfig } from './types';

function canUseStorage(): boolean {
  try {
    return typeof globalThis.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function loadHighScore(config: GameConfig): number {
  if (!canUseStorage()) return 0;
  try {
    const raw = globalThis.localStorage.getItem(config.storageKeys.highScore);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveHighScore(config: GameConfig, score: number): void {
  if (!canUseStorage()) return;
  try {
    globalThis.localStorage.setItem(config.storageKeys.highScore, String(Math.max(0, Math.floor(score))));
  } catch {
    // Storage quota or privacy mode — ignore gracefully
  }
}

export function loadMuted(config: GameConfig): boolean {
  if (!canUseStorage()) return false;
  try {
    return globalThis.localStorage.getItem(config.storageKeys.muted) === '1';
  } catch {
    return false;
  }
}

export function saveMuted(config: GameConfig, muted: boolean): void {
  if (!canUseStorage()) return;
  try {
    globalThis.localStorage.setItem(config.storageKeys.muted, muted ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}
