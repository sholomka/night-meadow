// В приложении окно уже занимает экран. Fullscreen API поверх него
// включает системный жест выхода вниз как раз во время первых свайпов.
export function browserFullscreenAvailable(nativeIOS: boolean, enabled: boolean): boolean {
  return !nativeIOS && enabled === true;
}
