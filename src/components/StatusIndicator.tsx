"use client";

import type { AgentStatus } from "@/lib/types";

const STATUS_META: Record<
  AgentStatus,
  { label: string; dot: string; text: string }
> = {
  idle: { label: "מוכן", dot: "bg-slate-500", text: "text-slate-400" },
  connecting: {
    label: "מתחבר…",
    dot: "bg-amber-400 animate-pulse",
    text: "text-amber-300",
  },
  listening: {
    label: "מקשיב",
    dot: "bg-emerald-400 animate-pulse",
    text: "text-emerald-300",
  },
  thinking: {
    label: "חושב…",
    dot: "bg-violet-400 animate-pulse",
    text: "text-violet-300",
  },
  speaking: {
    label: "מדבר",
    dot: "bg-sky-400 animate-pulse",
    text: "text-sky-300",
  },
  error: { label: "שגיאה", dot: "bg-rose-500", text: "text-rose-400" },
};

export default function StatusIndicator({ status }: { status: AgentStatus }) {
  const meta = STATUS_META[status];
  return (
    <div className="flex items-center justify-center gap-2">
      <span className={`h-2.5 w-2.5 rounded-full ${meta.dot}`} />
      <span className={`text-sm font-medium ${meta.text}`}>{meta.label}</span>
    </div>
  );
}
