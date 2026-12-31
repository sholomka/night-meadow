import { Capacitor, registerPlugin } from '@capacitor/core';
import { resultPng, resultText, type RunCard } from './result-card';

export const appLink = 'https://apps.apple.com/app/apple-store/id6849500361?pt=130025510&ct=nm_share&mt=8';
const ios = registerPlugin<{
  share(data: { png: string; text: string; url: string }): Promise<void>;
  review(): Promise<void>;
}>('RunResult');

export function eligibleForReview(previousBest: number, cleared: number): boolean {
  return previousBest === 0 && cleared >= 3;
}

let pending: AbortController | undefined;

export function cancelReview(): void {
  pending?.abort();
  pending = undefined;
}

export function scheduleReview(): void {
  if (Capacitor.getPlatform() !== 'ios' || document.hidden) return;
  cancelReview();
  pending = new AbortController();
  const { signal } = pending;
  for (const event of ['pointerdown', 'keydown', 'click', 'visibilitychange', 'pagehide', 'blur']) {
    window.addEventListener(event, cancelReview, { capture: true, signal });
  }
  const timer = window.setTimeout(() => {
    cancelReview();
    if (!document.hidden && !document.querySelector('dialog[open]')) {
      void ios.review().catch(() => {});
    }
  }, 2500);
  signal.addEventListener('abort', () => clearTimeout(timer));
}

export function bindShare(button: HTMLButtonElement, run: RunCard): void {
  const fallback = document.createElement('div');
  fallback.className = 'share-options';
  fallback.hidden = true;
  const actions = button.parentElement!;
  const previous = actions.nextElementSibling;
  if (previous?.classList.contains('share-options')) previous.remove();
  actions.after(fallback);
  button.onclick = async () => {
    if (button.disabled) return;
    button.disabled = true;
    const text = resultText(run);
    let png = '';
    try {
      png = resultPng(run);
      if (Capacitor.getPlatform() === 'ios' && Capacitor.isPluginAvailable('RunResult')) {
        await ios.share({ png, text, url: appLink });
        return;
      }
      if (navigator.share && navigator.canShare) {
        // Сохраняем активацию пользователя до вызова share.
        const bytes = Uint8Array.from(atob(png.split(',')[1]!), c => c.charCodeAt(0));
        const file = new File([bytes], 'night-meadow.png', { type: 'image/png' });
        const data = { files: [file], text, url: appLink };
        if (navigator.canShare(data)) {
          await navigator.share(data);
          return;
        }
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
    } finally {
      button.disabled = false;
    }
    fallback.replaceChildren();
    fallback.hidden = false;
    if (png) {
      const save = document.createElement('a');
      save.href = png;
      save.download = 'night-meadow.png';
      save.textContent = 'Save PNG';
      fallback.append(save);
    }
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'snd';
    copy.textContent = 'Copy result & link';
    copy.onclick = async () => {
      const message = text + '\n' + appLink;
      try {
        await navigator.clipboard.writeText(message);
        copy.textContent = 'Copied!';
      } catch {
        const manual = document.createElement('textarea');
        manual.readOnly = true;
        manual.value = message;
        manual.setAttribute('aria-label', 'Select and copy result and link');
        copy.replaceWith(manual);
        manual.select();
      }
    };
    fallback.append(copy);
    fallback.scrollIntoView({ block: 'nearest' });
  };
}
