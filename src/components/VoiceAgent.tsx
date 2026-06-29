"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GeminiLiveClient } from "@/lib/gemini-live-client";
import { AudioCapture } from "@/lib/audio-capture";
import { AudioPlayer } from "@/lib/audio-player";
import { buildSystemPrompt } from "@/lib/system-prompt";
import type {
  AgentStatus,
  LiveTokenResponse,
  PropertyData,
  Role,
  TranscriptEntry,
} from "@/lib/types";
import StatusIndicator from "./StatusIndicator";
import Transcript from "./Transcript";
import Visualizer from "./Visualizer";
import VoiceSettings from "./VoiceSettings";
import {
  DEFAULT_VOICE,
  FALLBACK_LIVE_MODELS,
  isTranslateModel,
  LIVE_VOICES,
  STORAGE_KEY_MODEL,
  STORAGE_KEY_VOICE,
  type LiveModelOption,
  type LiveOptionsResponse,
} from "@/lib/live-options";
import { getMicrophoneBlockReason } from "@/lib/media-support";

const EXAMPLE_QUESTIONS = [
  "יש בריכה?",
  "איך מגיעים?",
  "מה מדיניות הביטול?",
];

export default function VoiceAgent({ property }: { property: PropertyData }) {
  const [status, setStatus] = useState<AgentStatus>("idle");
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isActive, setIsActive] = useState(false);
  const [captureAnalyser, setCaptureAnalyser] = useState<AnalyserNode | null>(
    null,
  );
  const [playerAnalyser, setPlayerAnalyser] = useState<AnalyserNode | null>(
    null,
  );
  const [voices, setVoices] = useState<{ id: string; label: string }[]>(
    LIVE_VOICES.map((v) => ({ id: v.id, label: v.label })),
  );
  const [models, setModels] = useState<LiveModelOption[]>([
    ...FALLBACK_LIVE_MODELS,
  ]);
  const [selectedVoice, setSelectedVoice] = useState<string>(DEFAULT_VOICE);
  const [selectedModel, setSelectedModel] = useState<string>(
    FALLBACK_LIVE_MODELS[0].id,
  );
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [micBlockReason, setMicBlockReason] = useState<string | null>(null);

  const clientRef = useRef<GeminiLiveClient | null>(null);
  const captureRef = useRef<AudioCapture | null>(null);
  const playerRef = useRef<AudioPlayer | null>(null);
  const activeRef = useRef(false);

  const appendTranscript = useCallback((role: Role, chunk: string) => {
    setEntries((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role && last.pending) {
        const updated = { ...last, text: last.text + chunk };
        return [...prev.slice(0, -1), updated];
      }
      return [
        ...prev,
        {
          id:
            typeof crypto !== "undefined" && crypto.randomUUID
              ? crypto.randomUUID()
              : `${Date.now()}-${Math.random()}`,
          role,
          text: chunk,
          pending: true,
        },
      ];
    });
  }, []);

  const finalizePending = useCallback(() => {
    setEntries((prev) =>
      prev.map((e) => (e.pending ? { ...e, pending: false } : e)),
    );
  }, []);

  const teardown = useCallback(() => {
    activeRef.current = false;
    captureRef.current?.stop();
    captureRef.current = null;
    playerRef.current?.destroy();
    playerRef.current = null;
    clientRef.current?.close();
    clientRef.current = null;
    setCaptureAnalyser(null);
    setPlayerAnalyser(null);
    setIsActive(false);
  }, []);

  const handleStop = useCallback(() => {
    teardown();
    finalizePending();
    setStatus("idle");
  }, [teardown, finalizePending]);

  const handleVoiceChange = useCallback((voice: string) => {
    setSelectedVoice(voice);
    try {
      localStorage.setItem(STORAGE_KEY_VOICE, voice);
    } catch {
      // ignore
    }
  }, []);

  const handleModelChange = useCallback((model: string) => {
    setSelectedModel(model);
    try {
      localStorage.setItem(STORAGE_KEY_MODEL, model);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    setMicBlockReason(getMicrophoneBlockReason());
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const res = await fetch("/api/live-options");
        if (!res.ok) return;
        const data = (await res.json()) as LiveOptionsResponse;
        if (cancelled) return;

        setVoices(data.voices);
        setModels(data.models);

        const savedVoice = localStorage.getItem(STORAGE_KEY_VOICE);
        const savedModel = localStorage.getItem(STORAGE_KEY_MODEL);

        const voiceIds = new Set(data.voices.map((v) => v.id));
        const modelIds = new Set(data.models.map((m) => m.id));

        setSelectedVoice(
          savedVoice && voiceIds.has(savedVoice)
            ? savedVoice
            : data.defaultVoice,
        );
        setSelectedModel(
          savedModel && modelIds.has(savedModel)
            ? savedModel
            : data.defaultModel,
        );
      } catch {
        // keep fallbacks
      } finally {
        if (!cancelled) setOptionsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleStart = useCallback(async () => {
    console.log("[VoiceAgent] handleStart", {
      model: selectedModel,
      voice: selectedVoice,
    });

    const blockReason = getMicrophoneBlockReason();
    if (blockReason) {
      setError(blockReason);
      setMicBlockReason(blockReason);
      setStatus("error");
      return;
    }

    setError(null);
    setEntries([]);
    setStatus("connecting");
    activeRef.current = true;

    try {
      console.log("[VoiceAgent] requesting ephemeral token…");
      const res = await fetch("/api/live-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: selectedModel }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(body.error || `יצירת token נכשלה (${res.status}).`);
      }
      const { token, model } = (await res.json()) as LiveTokenResponse;
      console.log(
        "[VoiceAgent] got token; model=",
        model,
        "tokenLen=",
        token?.length,
      );

      if (!activeRef.current) return; // user cancelled mid-flight

      const player = new AudioPlayer();
      player.init(() => {
        // Playback queue drained — if still connected, go back to listening.
        if (activeRef.current) setStatus("listening");
      });
      playerRef.current = player;
      setPlayerAnalyser(player.analyser);

      const client = new GeminiLiveClient();
      clientRef.current = client;

      client.connect({
        token,
        model,
        voiceName: selectedVoice,
        systemPrompt: buildSystemPrompt(property),
        handlers: {
          onStatus: (s) => setStatus(s),
          onTranscript: appendTranscript,
          onTurnComplete: finalizePending,
          onAudioChunk: (pcm) => playerRef.current?.enqueue(pcm),
          onInterrupted: () => {
            playerRef.current?.flush();
            finalizePending();
          },
          onError: (msg) => {
            console.error("[VoiceAgent] onError:", msg);
            if (!activeRef.current) return;
            setError(msg);
            teardown();
            finalizePending();
            setStatus("error");
          },
          onClose: () => {
            console.warn("[VoiceAgent] onClose");
            if (!activeRef.current) return;
            teardown();
            finalizePending();
            setStatus("idle");
          },
        },
      });

      console.log("[VoiceAgent] starting microphone capture…");
      const capture = new AudioCapture();
      captureRef.current = capture;
      await capture.start({
        onChunk: (b64) => clientRef.current?.sendAudioChunk(b64),
      });
      console.log("[VoiceAgent] microphone capture started");

      if (!activeRef.current) {
        capture.stop();
        return;
      }
      setCaptureAnalyser(capture.analyser);
      setIsActive(true);
    } catch (err) {
      console.error("[VoiceAgent] handleStart caught:", err);
      let message = (err as Error).message || "שגיאה לא צפויה.";
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        message = "לא ניתנה הרשאת מיקרופון. אפשר/י גישה בהגדרות הדפדפן ונסה/י שוב.";
      } else if (err instanceof DOMException && err.name === "NotFoundError") {
        message = "לא נמצא מיקרופון במכשיר.";
      }
      setError(message);
      teardown();
      setStatus("error");
    }
  }, [
    property,
    selectedModel,
    selectedVoice,
    appendTranscript,
    finalizePending,
    teardown,
  ]);

  useEffect(() => {
    return () => teardown();
  }, [teardown]);

  const activeAnalyser =
    status === "speaking" ? playerAnalyser : captureAnalyser;

  return (
    <div className="flex flex-1 flex-col gap-4">
      {/* Visualizer + status card */}
      <section className="rounded-3xl border border-white/5 bg-white/[0.03] p-5 shadow-xl backdrop-blur">
        <Visualizer analyser={activeAnalyser} status={status} />
        <div className="mt-2">
          <StatusIndicator status={status} />
        </div>
      </section>

      {/* Transcript */}
      <section className="flex min-h-[220px] flex-1 flex-col rounded-3xl border border-white/5 bg-white/[0.03] p-3 shadow-xl backdrop-blur">
        <Transcript entries={entries} />
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {micBlockReason && !error && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          <p className="font-medium">⚠️ {micBlockReason}</p>
          <p className="mt-2 text-xs text-amber-200/80">
            במחשב: עצור את השרת והרץ{" "}
            <code className="rounded bg-black/20 px-1">npm run dev:mobile</code>
            , ואז פתח בטלפון כתובת שמתחילה ב-{" "}
            <code className="rounded bg-black/20 px-1">https://</code> (לא http).
          </p>
        </div>
      )}

      <VoiceSettings
        voices={voices}
        models={models}
        voice={selectedVoice}
        model={selectedModel}
        loading={optionsLoading}
        disabled={isActive || status === "connecting"}
        voiceDisabled={isTranslateModel(selectedModel)}
        onVoiceChange={handleVoiceChange}
        onModelChange={handleModelChange}
      />

      {isTranslateModel(selectedModel) && !isActive && status !== "connecting" && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          מודל 3.5 Live Translate מיועד לתרגום דיבור בזמן אמת — לא לסוכן קבלה.
          לשאלות על הנכס השתמשו ב-Gemini 2.5 Native Audio או 3.1 Flash Live.
        </div>
      )}

      {/* Controls */}
      <section className="flex flex-col items-center gap-3">
        {!isActive ? (
          <button
            onClick={handleStart}
            disabled={status === "connecting" || !!micBlockReason}
            className="w-full rounded-2xl bg-gradient-to-l from-sky-500 to-emerald-500 px-6 py-4 text-lg font-bold text-white shadow-lg transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {status === "connecting" ? "מתחבר…" : "🎤 התחל שיחה"}
          </button>
        ) : (
          <button
            onClick={handleStop}
            className="w-full rounded-2xl bg-rose-500/90 px-6 py-4 text-lg font-bold text-white shadow-lg transition hover:bg-rose-500 active:scale-[0.98]"
          >
            ⏹ סיים שיחה
          </button>
        )}

        {!isActive && status !== "connecting" && (
          <div className="flex flex-wrap justify-center gap-2 text-xs text-slate-400">
            <span className="text-slate-500">נסו:</span>
            {EXAMPLE_QUESTIONS.map((q) => (
              <span
                key={q}
                className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1"
              >
                {q}
              </span>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
