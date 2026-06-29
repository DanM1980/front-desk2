/**
 * Client-side constants for the Front Desk Voice POC.
 * The model name lives in env (GEMINI_LIVE_MODEL) and is delivered to the
 * client together with the ephemeral token from /api/live-token.
 */

// Gemini Live expects 16kHz PCM16 input and emits 24kHz PCM16 output.
export const INPUT_SAMPLE_RATE = 16000;
export const OUTPUT_SAMPLE_RATE = 24000;

// v1alpha is required for the Live API + ephemeral tokens.
// NOTE: ephemeral tokens MUST use the *Constrained* endpoint. The plain
// BidiGenerateContent endpoint only accepts a raw API key (`?key=`), and
// connecting to it with an ephemeral token closes the socket immediately.
export const LIVE_API_HOST = "generativelanguage.googleapis.com";
export const LIVE_API_WS_PATH =
  "/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained";

export function buildLiveWebSocketUrl(accessToken: string): string {
  return `wss://${LIVE_API_HOST}${LIVE_API_WS_PATH}?access_token=${encodeURIComponent(
    accessToken,
  )}`;
}
