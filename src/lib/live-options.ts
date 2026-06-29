/** Gemini Live prebuilt voices (Google). Label is shown in the UI. */
export const LIVE_VOICES = [
  { id: "Aoede", label: "Aoede — קליל (ברירת מחדל)" },
  { id: "Puck", label: "Puck — עליז" },
  { id: "Kore", label: "Kore — יציב" },
  { id: "Charon", label: "Charon — אינפורמטיבי" },
  { id: "Fenrir", label: "Fenrir — נלהב" },
  { id: "Leda", label: "Leda — צעיר" },
  { id: "Orus", label: "Orus — רציני" },
  { id: "Zephyr", label: "Zephyr — בהיר" },
  { id: "Achernar", label: "Achernar — רך" },
  { id: "Sulafat", label: "Sulafat — חם" },
  { id: "Despina", label: "Despina — חלק" },
  { id: "Vindemiatrix", label: "Vindemiatrix — עדין" },
  { id: "Gacrux", label: "Gacrux — בוגר" },
  { id: "Sadaltager", label: "Sadaltager — ידעני" },
  { id: "Enceladus", label: "Enceladus — נשימתי" },
  { id: "Algieba", label: "Algieba — חלק" },
  { id: "Erinome", label: "Erinome — ברור" },
  { id: "Iapetus", label: "Iapetus — צלול" },
  { id: "Callirrhoe", label: "Callirrhoe — נינוח" },
  { id: "Autonoe", label: "Autonoe — בהיר" },
  { id: "Umbriel", label: "Umbriel — רגוע" },
  { id: "Laomedeia", label: "Laomedeia — אופטימי" },
  { id: "Schedar", label: "Schedar — שוויוני" },
  { id: "Achird", label: "Achird — ידידותי" },
  { id: "Sadachbia", label: "Sadachbia — חי" },
  { id: "Algenib", label: "Algenib — גרוסי" },
  { id: "Zubenelgenubi", label: "Zubenelgenubi — קז'ואל" },
  { id: "Rasalgethi", label: "Rasalgethi — אינפורמטיבי" },
  { id: "Alnilam", label: "Alnilam — נחרץ" },
  { id: "Pulcherrima", label: "Pulcherrima — קדימה" },
] as const;

export const DEFAULT_VOICE = "Aoede";

/** Fallback if the models API is unreachable. */
export const FALLBACK_LIVE_MODELS = [
  {
    id: "gemini-2.5-flash-native-audio-preview-09-2025",
    label: "Gemini 2.5 Flash Native Audio (Preview 09/2025)",
  },
  {
    id: "gemini-2.5-flash-native-audio-preview-12-2025",
    label: "Gemini 2.5 Flash Native Audio (Preview 12/2025)",
  },
  {
    id: "gemini-2.5-flash-native-audio-latest",
    label: "Gemini 2.5 Flash Native Audio (Latest)",
  },
  {
    id: "gemini-3.1-flash-live-preview",
    label: "Gemini 3.1 Flash Live (Preview)",
  },
  {
    id: "gemini-3.5-live-translate-preview",
    label: "Gemini 3.5 Live Translate — תרגום בזמן אמת (לא סוכן)",
  },
] as const;

/** Live Translate models stream audio in → translated audio out (no agent/tools). */
export function isTranslateModel(model: string): boolean {
  return stripModelsPrefix(model).includes("live-translate");
}

export const STORAGE_KEY_VOICE = "front-desk-voice";
export const STORAGE_KEY_MODEL = "front-desk-model-v2";

export interface LiveModelOption {
  id: string;
  label: string;
}

export interface LiveOptionsResponse {
  voices: { id: string; label: string }[];
  models: LiveModelOption[];
  defaultVoice: string;
  defaultModel: string;
}

export function stripModelsPrefix(name: string): string {
  return name.startsWith("models/") ? name.slice("models/".length) : name;
}
