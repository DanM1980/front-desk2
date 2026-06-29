/** Shared types for the Front Desk Voice POC. */

export interface PropertyData {
  propertyName: string;
  description: string;
  checkin: string;
  checkout: string;
  amenities: string[];
  policies: {
    cancellation: string;
    pets: string;
    smoking: string;
    children: string;
  };
  directions: string;
  attractions: string[];
  faq: { q: string; a: string }[];
}

export type Role = "user" | "agent";

export interface TranscriptEntry {
  id: string;
  role: Role;
  text: string;
  /** Marks an entry that is still being streamed in (not yet finalized). */
  pending: boolean;
}

export type AgentStatus =
  | "idle"
  | "connecting"
  | "listening"
  | "thinking"
  | "speaking"
  | "error";

/** Token + model payload returned by /api/live-token. */
export interface LiveTokenResponse {
  token: string;
  model: string;
}

/** Callbacks the UI layer registers on the Gemini Live client. */
export interface LiveClientHandlers {
  onStatus: (status: AgentStatus) => void;
  /** Streamed transcript chunk for a given role. */
  onTranscript: (role: Role, textChunk: string) => void;
  /** A turn (user or agent) finished; finalize the pending bubble. */
  onTurnComplete: () => void;
  /** Output audio chunk (raw PCM16 @ 24kHz) decoded from base64. */
  onAudioChunk: (pcm: ArrayBuffer) => void;
  /** Barge-in: the user interrupted; drop any queued audio immediately. */
  onInterrupted: () => void;
  onError: (message: string) => void;
  onClose: () => void;
}
