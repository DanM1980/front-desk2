"use client";

import type { LiveModelOption } from "@/lib/live-options";

interface VoiceSettingsProps {
  voices: { id: string; label: string }[];
  models: LiveModelOption[];
  voice: string;
  model: string;
  disabled?: boolean;
  voiceDisabled?: boolean;
  loading?: boolean;
  onVoiceChange: (voice: string) => void;
  onModelChange: (model: string) => void;
}

const selectClass =
  "w-full rounded-xl border border-white/10 bg-slate-900/60 px-3 py-2.5 text-sm text-slate-100 outline-none transition focus:border-sky-400/50 focus:ring-2 focus:ring-sky-400/20 disabled:cursor-not-allowed disabled:opacity-50";

export default function VoiceSettings({
  voices,
  models,
  voice,
  model,
  disabled = false,
  voiceDisabled = false,
  loading = false,
  onVoiceChange,
  onModelChange,
}: VoiceSettingsProps) {
  return (
    <section className="rounded-2xl border border-white/5 bg-white/[0.03] p-4">
      <h2 className="mb-3 text-sm font-medium text-slate-300">הגדרות קול ומנוע</h2>
      <div className="grid gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs text-slate-400">מנוע (מודל Gemini Live)</span>
          <select
            className={selectClass}
            value={model}
            disabled={disabled || loading || models.length === 0}
            onChange={(e) => onModelChange(e.target.value)}
          >
            {loading ? (
              <option value="">טוען מודלים…</option>
            ) : (
              models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))
            )}
          </select>
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs text-slate-400">קול (Google)</span>
          <select
            className={selectClass}
            value={voice}
            disabled={disabled || voiceDisabled || loading || voices.length === 0}
            onChange={(e) => onVoiceChange(e.target.value)}
          >
            {voices.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
        ניתן לשנות רק לפני תחילת שיחה. הקול והמנוע נשמרים בדפדפן.
        {voiceDisabled && " מודל תרגום אינו תומך בבחירת קול."}
      </p>
    </section>
  );
}
