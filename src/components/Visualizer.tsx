"use client";

import { useEffect, useRef } from "react";
import type { AgentStatus } from "@/lib/types";

interface VisualizerProps {
  analyser: AnalyserNode | null;
  status: AgentStatus;
}

const COLORS: Partial<Record<AgentStatus, string>> = {
  speaking: "#38bdf8", // sky-400
  listening: "#34d399", // emerald-400
  thinking: "#a78bfa", // violet-400
  connecting: "#fbbf24", // amber-400
};

export default function Visualizer({ analyser, status }: VisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
    };
    resize();

    const bars = 32;
    const data = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const color = COLORS[status] ?? "#475569";
      const centerY = h / 2;
      const barWidth = (w / bars) * 0.55;
      const gap = w / bars;

      let values: number[];
      if (analyser && data && (status === "speaking" || status === "listening")) {
        analyser.getByteFrequencyData(data);
        values = new Array(bars).fill(0).map((_, i) => {
          const idx = Math.floor((i / bars) * data.length);
          return data[idx] / 255;
        });
      } else {
        // Gentle idle wave.
        const t = Date.now() / 600;
        values = new Array(bars)
          .fill(0)
          .map((_, i) => 0.06 + 0.04 * Math.abs(Math.sin(t + i * 0.4)));
      }

      ctx.fillStyle = color;
      for (let i = 0; i < bars; i++) {
        const amp = Math.max(0.04, values[i]);
        const barHeight = amp * h * 0.85;
        const x = i * gap + (gap - barWidth) / 2;
        const y = centerY - barHeight / 2;
        const r = barWidth / 2;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, r);
        ctx.fill();
      }

      rafRef.current = requestAnimationFrame(draw);
    };

    draw();
    window.addEventListener("resize", resize);

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener("resize", resize);
    };
  }, [analyser, status]);

  const isActive =
    status === "speaking" || status === "listening" || status === "thinking";

  return (
    <div className="relative flex h-40 items-center justify-center">
      {isActive && (
        <span
          className="animate-pulse-ring absolute h-28 w-28 rounded-full"
          style={{
            backgroundColor: COLORS[status] ?? "#475569",
            opacity: 0.15,
          }}
        />
      )}
      <canvas ref={canvasRef} className="h-32 w-full" />
    </div>
  );
}
