import { OUTPUT_SAMPLE_RATE } from "@/config";

/**
 * Plays a continuous stream of 24kHz PCM16 audio chunks coming from Gemini.
 *
 * Chunks are scheduled back-to-back on a dedicated AudioContext so playback is
 * smooth. On barge-in we call flush() to stop everything immediately.
 */
export class AudioPlayer {
  private audioContext: AudioContext | null = null;
  private nextStartTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  analyser: AnalyserNode | null = null;
  private onIdle: (() => void) | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  init(onIdle?: () => void): void {
    this.onIdle = onIdle ?? null;
    if (!this.audioContext) {
      // Request a 24kHz context to match the server output. If the browser
      // ignores the hint, the AudioBuffer below still uses 24kHz and the
      // browser resamples on output.
      this.audioContext = new AudioContext({ sampleRate: OUTPUT_SAMPLE_RATE });
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.connect(this.audioContext.destination);
    }
  }

  /** Enqueues a raw PCM16 (little-endian) chunk for playback. */
  enqueue(pcm: ArrayBuffer): void {
    if (!this.audioContext || !this.analyser) return;
    const ctx = this.audioContext;

    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const int16 = new Int16Array(pcm);
    if (int16.length === 0) return;

    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 32768;
    }

    const buffer = ctx.createBuffer(1, float32.length, OUTPUT_SAMPLE_RATE);
    buffer.getChannelData(0).set(float32);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.analyser);

    const now = ctx.currentTime;
    const startAt = Math.max(now, this.nextStartTime);
    source.start(startAt);
    this.nextStartTime = startAt + buffer.duration;

    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
      this.scheduleIdleCheck();
    };
  }

  /** Barge-in: stop and drop all queued/playing audio immediately. */
  flush(): void {
    for (const source of this.activeSources) {
      try {
        source.onended = null;
        source.stop();
        source.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeSources.clear();
    this.nextStartTime = this.audioContext?.currentTime ?? 0;
  }

  private scheduleIdleCheck(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      if (this.activeSources.size === 0) {
        this.onIdle?.();
      }
    }, 120);
  }

  destroy(): void {
    this.flush();
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.analyser) {
      this.analyser.disconnect();
      this.analyser = null;
    }
    if (this.audioContext) {
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }
    this.nextStartTime = 0;
  }
}
