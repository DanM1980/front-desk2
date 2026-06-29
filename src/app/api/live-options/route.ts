import { NextResponse } from "next/server";
import {
  DEFAULT_VOICE,
  FALLBACK_LIVE_MODELS,
  LIVE_VOICES,
  stripModelsPrefix,
  type LiveModelOption,
} from "@/lib/live-options";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_MODEL = "gemini-2.5-flash-native-audio-preview-09-2025";

/**
 * Returns UI options: available Live models (from the user's API key) and
 * the static list of prebuilt voices.
 */
export async function GET() {
  const apiKey = process.env.GEMINI_API_KEY;
  const defaultModel = process.env.GEMINI_LIVE_MODEL || DEFAULT_MODEL;

  if (!apiKey) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY חסר." },
      { status: 500 },
    );
  }

  let models: LiveModelOption[] = [...FALLBACK_LIVE_MODELS];

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}&pageSize=200`,
      { cache: "no-store" },
    );

    if (res.ok) {
      const data = (await res.json()) as {
        models?: Array<{
          name?: string;
          displayName?: string;
          supportedGenerationMethods?: string[];
        }>;
      };

      const live = (data.models ?? [])
        .filter((m) =>
          m.supportedGenerationMethods?.includes("bidiGenerateContent"),
        )
        .map((m) => ({
          id: stripModelsPrefix(m.name ?? ""),
          label: m.displayName || stripModelsPrefix(m.name ?? ""),
        }))
        .filter((m) => m.id);

      if (live.length > 0) {
        models = live;
      }
    }
  } catch (err) {
    console.warn("[live-options] models fetch failed:", err);
  }

  return NextResponse.json({
    voices: LIVE_VOICES.map((v) => ({ id: v.id, label: v.label })),
    models,
    defaultVoice: DEFAULT_VOICE,
    defaultModel,
  });
}
