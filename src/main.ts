import './style.css';
import { GAME_CONFIG } from './core/config';
import { GameEngine } from './core/game-engine';
import { InputController } from './input/input-controller';
import { SceneController } from './three/scene-controller';
import { UiController } from './ui/ui-controller';

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas');
  const uiRoot = document.getElementById('ui-layer');
  if (!(canvas instanceof HTMLCanvasElement) || !(uiRoot instanceof HTMLElement)) {
    throw new Error('Elemen #game-canvas atau #ui-layer tidak ditemukan di index.html');
  }

  const engine = new GameEngine(GAME_CONFIG);
  let sceneController: SceneController;

  const ui = new UiController(uiRoot, {
    onStart: () => sceneController.startGame(),
    onRetryAssets: () => void sceneController.reloadAssets(),
    onTogglePreview: () => sceneController.togglePreview(),
    onToggleMute: () => sceneController.toggleMute(),
    onTogglePause: () => sceneController.togglePause(),
    onReturnMenu: () => sceneController.returnToMenu(),
  });

  sceneController = new SceneController(canvas, engine, {
    onSnapshot: (snapshot) => ui.render(snapshot),
  });

  const input = new InputController(canvas, {
    onAction: (action) => sceneController.handleAction(action),
    onTogglePause: () => sceneController.togglePause(),
    onToggleMute: () => sceneController.toggleMute(),
    onQuickStart: () => {
      const phase = engine.getPhase();
      if (phase === 'menu' || phase === 'gameover') {
        sceneController.startGame();
      }
    },
  });

  ui.render(engine.getSnapshot());

  window.addEventListener(
    'beforeunload',
    () => {
      input.dispose();
      ui.dispose();
      sceneController.dispose();
    },
    { once: true },
  );
}

bootstrap();
