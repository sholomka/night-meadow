// Меняем разрешение мира только после нескольких секунд устойчивой нагрузки.
// Разрешение интерфейса, проекция камеры и направление прицела не меняются.
export class AdaptiveResolution {
  scale = 1;
  private elapsed = 0;
  private frames = 0;
  private fast = 0;

  sample(dt:number) {
    // Пропускаем паузы, но учитываем серию очень медленных кадров.
    if (!(dt > 0 && dt <= 1)) return false;
    dt=Math.min(.2,dt);
    this.elapsed += dt;
    this.frames++;
    if (this.elapsed < 2.5) return false;
    const fps = this.frames / this.elapsed;
    this.frames = this.elapsed = 0;
    this.fast = fps >= 53 ? this.fast+1 : 0;
    const old = this.scale;
    if (fps < 32) this.scale = Math.max(.7,old-.15);
    else if (this.fast >= 3) {
      this.scale = Math.min(1,old+.15);
      this.fast = 0;
    }
    return old !== this.scale;
  }
}
