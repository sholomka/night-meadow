import type { Input } from '../core/types';

const STICK_DEAD_ZONE = 0.2;

interface GamepadSample {
  axes: readonly number[];
  buttons: readonly { pressed: boolean }[];
}

interface Buttons {
  confirm: boolean;
  cancel: boolean;
  ultimate: boolean;
}

const RELEASED: Buttons = { confirm: false, cancel: false, ultimate: false };
const IDLE: Input = { moveX: 0, moveY: 0 };

export function mapGamepad(gamepad: GamepadSample, previous: Buttons = RELEASED) {
  const pressed = (index: number) => gamepad.buttons[index]?.pressed ?? false;
  const down: Buttons = { confirm: pressed(0), cancel: pressed(1), ultimate: pressed(5) || pressed(7) };
  const edges: Buttons = {
    confirm: down.confirm && !previous.confirm,
    cancel: down.cancel && !previous.cancel,
    ultimate: down.ultimate && !previous.ultimate,
  };

  const stickX = gamepad.axes[0] ?? 0;
  const stickY = gamepad.axes[1] ?? 0;
  const dpadX = Number(pressed(15)) - Number(pressed(14));
  const dpadY = Number(pressed(13)) - Number(pressed(12));
  let movement: Input = { moveX: 0, moveY: 0 };
  if (dpadX || dpadY) {
    const length = Math.hypot(dpadX, dpadY);
    movement = { moveX: dpadX / length, moveY: dpadY / length };
  } else {
    const length = Math.hypot(stickX, stickY);
    if (length > STICK_DEAD_ZONE) {
      const magnitude = (Math.min(length, 1) - STICK_DEAD_ZONE) / (1 - STICK_DEAD_ZONE);
      movement = { moveX: (stickX / length) * magnitude, moveY: (stickY / length) * magnitude };
    }
  }
  return { movement, down, edges };
}

export class GamepadInput {
  private previous = RELEASED;
  private index?: number;
  private id?: string;
  private blocked = false;

  poll(): Input {
    if (this.blocked) return IDLE;
    let gamepad: Gamepad | undefined;
    try {
      gamepad = navigator.getGamepads?.().find(pad => pad?.connected && pad.mapping === 'standard') ?? undefined;
    } catch (error) {
      if (!(error instanceof DOMException) || error.name !== 'SecurityError') throw error;
      this.blocked = true;
      return IDLE;
    }
    const samePad = gamepad?.index === this.index && gamepad?.id === this.id;
    this.index = gamepad?.index;
    this.id = gamepad?.id;
    const mapped = gamepad && mapGamepad(gamepad, samePad ? this.previous : RELEASED);
    this.previous = mapped?.down ?? RELEASED;
    if (!mapped || document.hidden || !document.hasFocus()) return IDLE;

    // Используем те же обработчики действий, что и клавиатура.
    const { edges } = mapped;
    const code = edges.cancel ? 'Escape' : edges.confirm ? 'Space' : edges.ultimate ? 'KeyQ' : undefined;
    if (code) window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true }));
    return mapped.movement;
  }
}
