import type { InputController, JoystickMode } from '../input/input';

const STICK_KEY = 'night-meadow-joystick';
const modes: Record<JoystickMode, [string, string]> = {
  fixed: ['Classic', 'Drag the stick in the lower left corner.'],
  floating: ['Floating', 'Drag anywhere to place the stick and steer.'],
  adaptive: ['Adaptive', 'Drag anywhere. A short swipe reaches full speed.'],
  follow: ['Follow Finger', 'Hold to move toward that spot. Lift to stop.'],
};

export function setupMovementMode(input: InputController): void {
  let saved: string | null = null;
  try { saved = localStorage.getItem(STICK_KEY); } catch { /* Хранилище недоступно. */ }
  if (!matchMedia('(pointer: coarse)').matches) {
    input.mode = saved === 'floating' ? 'floating' : 'fixed';
    return;
  }

  const panel = document.getElementById('pauseMovement')!;
  for (const event of ['pointerdown', 'click']) {
    panel.addEventListener(event, e => e.stopPropagation());
  }

  const controls = ['stick', 'pauseStick'].map(id => ({
    select: document.getElementById(id) as HTMLSelectElement,
    hint: document.getElementById(id + 'Hint')!,
  }));
  const keys = Object.keys(modes) as JoystickMode[];
  function apply(mode: JoystickMode): void {
    input.mode = mode;
    for (const { select, hint } of controls) {
      select.value = mode;
      hint.textContent = modes[mode][1];
    }
    document.getElementById('steerHint')!.textContent =
      mode === 'follow' ? 'Hold where you want to move.' : modes[mode][1];
  }

  for (const { select } of controls) {
    for (const key of keys) select.add(new Option(modes[key][0], key));
    // Стрелки должны менять выбор, а не управлять героем.
    select.addEventListener('keydown', e => e.stopPropagation());
    select.addEventListener('change', () => {
      input.clear();
      apply(select.value as JoystickMode);
      try { localStorage.setItem(STICK_KEY, input.mode); } catch { /* До перезагрузки. */ }
    });
  }
  apply(keys.find(key => key === saved) ?? 'floating');
}
