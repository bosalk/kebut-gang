import rawConfig from '../config/game-config.json';
import type { GameConfig } from './types';

export const GAME_CONFIG: GameConfig = rawConfig as unknown as GameConfig;
