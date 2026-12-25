import { classifySwipe } from '../core/input-buffer';
import type { InputAction } from '../core/types';

export interface InputCallbacks {
  onAction: (action: InputAction) => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onQuickStart: () => void;
}

export class InputController {
  private readonly target: HTMLElement;
  private readonly callbacks: InputCallbacks;
  private pointerId: number | null = null;
  private startX = 0;
  private startY = 0;
  private swipeConsumed = false;

  constructor(target: HTMLElement, callbacks: InputCallbacks) {
    this.target = target;
    this.callbacks = callbacks;
    this.attach();
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const code = event.code;
    if (
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'Space'
    ) {
      event.preventDefault();
    }

    if (event.repeat) return;

    switch (code) {
      case 'KeyA':
      case 'ArrowLeft':
        this.callbacks.onAction('left');
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.callbacks.onAction('right');
        break;
      case 'KeyW':
      case 'ArrowUp':
      case 'Space':
        this.callbacks.onAction('jump');
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.callbacks.onAction('duck');
        break;
      case 'KeyP':
      case 'Escape':
        this.callbacks.onTogglePause();
        break;
      case 'KeyM':
        this.callbacks.onToggleMute();
        break;
      case 'Enter':
        this.callbacks.onQuickStart();
        break;
    }
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (this.pointerId !== null) return;
    this.pointerId = event.pointerId;
    this.startX = event.clientX;
    this.startY = event.clientY;
    this.swipeConsumed = false;
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId || this.swipeConsumed) return;
    const dx = event.clientX - this.startX;
    const dy = event.clientY - this.startY;
    const action = classifySwipe(dx, dy, 26);
    if (action) {
      this.swipeConsumed = true;
      this.callbacks.onAction(action);
    }
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) return;
    if (!this.swipeConsumed) {
      const dx = event.clientX - this.startX;
      const dy = event.clientY - this.startY;
      const action = classifySwipe(dx, dy, 20);
      if (action) {
        this.callbacks.onAction(action);
      }
    }
    this.pointerId = null;
    this.swipeConsumed = false;
  };

  private readonly handleTouchMove = (event: TouchEvent): void => {
    event.preventDefault();
  };

  private attach(): void {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    this.target.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    this.target.addEventListener('touchmove', this.handleTouchMove, { passive: false });
  }

  dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    this.target.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.target.removeEventListener('touchmove', this.handleTouchMove);
  }
}
