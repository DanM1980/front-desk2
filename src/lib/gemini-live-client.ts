import { buildLiveWebSocketUrl } from "@/config";
import { DEFAULT_VOICE, isTranslateModel } from "@/lib/live-options";
import type { LiveClientHandlers } from "./types";

/** BCP-47 target language for Live Translate sessions (Hebrew front desk). */
const TRANSLATE_TARGET_LANGUAGE = "he";

/** Decodes a base64 string into an ArrayBuffer (browser). */
function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

interface ConnectOptions {
  token: string;
  model: string;
  voiceName?: string;
  systemPrompt: string;
  handlers: LiveClientHandlers;
}

/**
 * Manages a single Gemini Multimodal Live API session over WebSocket.
 *
 * Responsibilities:
 *  - open the socket with the ephemeral token,
 *  - send the initial `setup` message (model, Hebrew voice, transcription, barge-in),
 *  - stream microphone audio up,
 *  - parse server messages (audio out, transcripts, interrupted, turnComplete).
 */
const LOG = "[live-client]";

export class GeminiLiveClient {
  private ws: WebSocket | null = null;
  private handlers: LiveClientHandlers | null = null;
  private isSetupComplete = false;
  private closedByUser = false;
  /** Mic audio is held until the opening greeting finishes (avoids 1007/1011). */
  private audioInputEnabled = false;
  private openingGreetingPending = false;
  private translateMode = false;

  connect(opts: ConnectOptions): void {
    this.handlers = opts.handlers;
    this.closedByUser = false;
    this.isSetupComplete = false;
    this.audioInputEnabled = false;
    this.openingGreetingPending = false;
    this.translateMode = isTranslateModel(opts.model);

    const url = buildLiveWebSocketUrl(opts.token);
    console.log(
      `${LOG} connecting…`,
      "model=",
      opts.model,
      "voice=",
      opts.voiceName ?? DEFAULT_VOICE,
      "tokenPreview=",
      opts.token.slice(0, 16) + "…",
      "url=",
      url.replace(/access_token=[^&]+/, "access_token=***"),
    );

    const ws = new WebSocket(url);
    ws.binaryType = "arraybuffer";
    this.ws = ws;

    this.handlers.onStatus("connecting");

    ws.onopen = () => {
      console.log(`${LOG} ws OPEN — sending setup`);
      this.sendSetup(opts.model, opts.systemPrompt, opts.voiceName);
    };

    ws.onmessage = (event) => {
      this.handleMessage(event.data);
    };

    ws.onerror = (event) => {
      console.error(`${LOG} ws ERROR`, event);
      this.handlers?.onError("שגיאת חיבור ל-Gemini Live (ws error).");
    };

    ws.onclose = (event) => {
      console.warn(
        `${LOG} ws CLOSE`,
        "code=",
        event.code,
        "reason=",
        event.reason || "(none)",
        "wasClean=",
        event.wasClean,
        "setupComplete=",
        this.isSetupComplete,
        "closedByUser=",
        this.closedByUser,
      );
      if (!this.closedByUser) {
        // Surface ANY unexpected close (even "clean" ones) — Gemini often
        // closes cleanly with a code/reason when the token or model is bad.
        if (!this.isSetupComplete) {
          const reason = event.reason ? ` — ${event.reason}` : "";
          this.handlers?.onError(
            `החיבור נסגר לפני שהושלם setup (code ${event.code}${reason}). ` +
              `בדוק שהמודל זמין במפתח ושה-token תקין.`,
          );
        } else if (event.code !== 1000) {
          const reason = event.reason ? ` — ${event.reason}` : "";
          this.handlers?.onError(
            `החיבור נסגר באמצע (code ${event.code}${reason}).`,
          );
        } else if (!event.wasClean) {
          this.handlers?.onError(`החיבור נסגר באמצע (code ${event.code}).`);
        }
      }
      this.handlers?.onClose();
    };
  }

  private sendSetup(
    model: string,
    systemPrompt: string,
    voiceName: string = DEFAULT_VOICE,
  ): void {
    const modelName = model.startsWith("models/") ? model : `models/${model}`;

    const setup = this.translateMode
      ? {
          setup: {
            model: modelName,
            generationConfig: {
              responseModalities: ["AUDIO"],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              translationConfig: {
                targetLanguageCode: TRANSLATE_TARGET_LANGUAGE,
                echoTargetLanguage: true,
              },
            },
          },
        }
      : {
          setup: {
            model: modelName,
            generationConfig: {
              responseModalities: ["AUDIO"],
              temperature: 0.8,
              thinkingConfig: { thinkingBudget: 0 },
              // NOTE: native-audio models are multilingual and detect the spoken
              // language automatically from the system prompt / conversation.
              // They REJECT an explicit speechConfig.languageCode (close 1007),
              // so we only set the voice. Hebrew is enforced via the system prompt.
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
            systemInstruction: { parts: [{ text: systemPrompt }] },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            realtimeInputConfig: {
              automaticActivityDetection: {},
              activityHandling: "START_OF_ACTIVITY_INTERRUPTS",
            },
          },
        };

    console.log(`${LOG} → setup`, setup);
    this.send(setup);
  }

  /** Prompts the model to speak first (opening greeting per system instruction). */
  private requestOpeningTurn(): void {
    // Use realtime text (not clientContent) so we don't mix content modes with
    // the upcoming mic stream. Audio stays gated until the greeting completes.
    this.send({
      realtimeInput: {
        text: "שלום",
      },
    });
  }

  /** Sends a base64-encoded PCM16 @ 16kHz audio chunk. */
  sendAudioChunk(base64Pcm: string): void {
    if (!this.isSetupComplete || !this.audioInputEnabled) return;
    this.send({
      realtimeInput: {
        audio: {
          mimeType: "audio/pcm;rate=16000",
          data: base64Pcm,
        },
      },
    });
  }

  private async handleMessage(data: unknown): Promise<void> {
    let text: string;
    if (typeof data === "string") {
      text = data;
    } else if (data instanceof ArrayBuffer) {
      text = new TextDecoder().decode(data);
    } else if (data instanceof Blob) {
      text = await data.text();
    } else {
      return;
    }

    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(text);
    } catch {
      console.warn(`${LOG} ← non-JSON message`, text.slice(0, 200));
      return;
    }

    console.log(`${LOG} ← message keys:`, Object.keys(msg), msg);

    if (!this.handlers) return;

    // setupComplete: session ready. Agent models get a text nudge; translate
    // models accept audio only — enable the mic immediately.
    if ("setupComplete" in msg) {
      this.isSetupComplete = true;
      if (this.translateMode) {
        console.log(
          `${LOG} setupComplete ✓ — translate mode, enabling mic stream`,
        );
        this.audioInputEnabled = true;
        this.handlers.onStatus("listening");
      } else {
        console.log(`${LOG} setupComplete ✓ — requesting opening greeting`);
        this.openingGreetingPending = true;
        this.requestOpeningTurn();
      }
      return;
    }

    const serverContent = msg.serverContent as
      | Record<string, unknown>
      | undefined;

    if (serverContent) {
      // Barge-in: user interrupted while the agent was speaking.
      if (serverContent.interrupted === true) {
        this.handlers.onInterrupted();
        this.handlers.onStatus("listening");
      }

      // User speech transcription.
      const inputTr = serverContent.inputTranscription as
        | { text?: string }
        | undefined;
      if (inputTr?.text) {
        this.handlers.onTranscript("user", inputTr.text);
      }

      // Agent speech transcription.
      const outputTr = serverContent.outputTranscription as
        | { text?: string }
        | undefined;
      if (outputTr?.text) {
        this.handlers.onTranscript("agent", outputTr.text);
      }

      // Output audio parts.
      const modelTurn = serverContent.modelTurn as
        | { parts?: Array<Record<string, unknown>> }
        | undefined;
      if (modelTurn?.parts) {
        for (const part of modelTurn.parts) {
          const inlineData = part.inlineData as
            | { mimeType?: string; data?: string }
            | undefined;
          if (inlineData?.data) {
            this.handlers.onStatus("speaking");
            const pcm = base64ToArrayBuffer(inlineData.data);
            this.handlers.onAudioChunk(pcm);
          }
        }
      }

      if (serverContent.turnComplete === true) {
        if (this.openingGreetingPending) {
          console.log(`${LOG} opening greeting done — enabling mic stream`);
          this.openingGreetingPending = false;
          this.audioInputEnabled = true;
        }
        this.handlers.onTurnComplete();
        this.handlers.onStatus("listening");
      }
    }

    // Server is going to disconnect soon — close cleanly.
    if ("goAway" in msg) {
      this.close();
    }

    // toolCall is irrelevant for this POC (no tools) — ignored.
  }

  private send(obj: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }

  close(): void {
    this.closedByUser = true;
    this.isSetupComplete = false;
    this.audioInputEnabled = false;
    this.openingGreetingPending = false;
    this.translateMode = false;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  get ready(): boolean {
    return this.isSetupComplete;
  }
}
