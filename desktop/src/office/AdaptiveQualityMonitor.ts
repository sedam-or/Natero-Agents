export type QualityTier = 'standard' | 'low';

export class AdaptiveQualityMonitor {
  static readonly SLOW_FRAME_THRESHOLD_MS = 40;
  static readonly SUSTAINED_SLOW_FRAME_MS = 2000;

  readonly SLOW_FRAME_THRESHOLD_MS = AdaptiveQualityMonitor.SLOW_FRAME_THRESHOLD_MS;
  readonly SUSTAINED_SLOW_FRAME_MS = AdaptiveQualityMonitor.SUSTAINED_SLOW_FRAME_MS;

  private _tier: QualityTier = 'standard';
  private slowFrameAccumMs = 0;

  get tier(): QualityTier {
    return this._tier;
  }

  recordFrame(frameMs: number): QualityTier {
    if (this._tier === 'low') return this._tier;
    if (!Number.isFinite(frameMs) || frameMs <= 0) return this._tier;

    if (frameMs > AdaptiveQualityMonitor.SLOW_FRAME_THRESHOLD_MS) {
      this.slowFrameAccumMs += frameMs;
      if (this.slowFrameAccumMs >= AdaptiveQualityMonitor.SUSTAINED_SLOW_FRAME_MS) {
        this._tier = 'low';
        this.slowFrameAccumMs = 0;
      }
    } else {
      this.slowFrameAccumMs = 0;
    }

    return this._tier;
  }
}
