/** Whether the page runs in a secure context (HTTPS or localhost). */
export function isSecureMediaContext(): boolean {
  if (typeof window === "undefined") return true;
  return window.isSecureContext;
}

/** Whether getUserMedia is available in this browser. */
export function canUseMicrophone(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function"
  );
}

/**
 * Returns a Hebrew explanation when the mic cannot be used, or null if OK.
 */
export function getMicrophoneBlockReason(): string | null {
  if (!isSecureMediaContext()) {
    return (
      "הדפדפן חוסם מיקרופון בחיבור לא מאובטח (HTTP). " +
      "פתח/י את האתר דרך HTTPS — למשל https://כתובת-ה-IP:3000"
    );
  }
  if (!canUseMicrophone()) {
    return "הדפדפן שלך לא תומך בגישה למיקרופון.";
  }
  return null;
}
