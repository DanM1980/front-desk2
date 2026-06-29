import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_MODEL = "gemini-2.5-flash-native-audio-preview-09-2025";

/**
 * Mints a short-lived ephemeral token for the browser to open a Gemini Live
 * WebSocket directly. The long-lived GEMINI_API_KEY never leaves the server.
 *
 * Optional JSON body: { "model": "gemini-2.5-flash-native-audio-latest" }
 */
export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  const envModel = process.env.GEMINI_LIVE_MODEL || DEFAULT_MODEL;

  let requestedModel: string | undefined;
  try {
    const body = (await request.json()) as { model?: string };
    requestedModel = body.model?.trim() || undefined;
  } catch {
    // empty body is fine
  }

  const model = requestedModel || envModel;

  if (!apiKey) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY חסר. צור .env.local לפי .env.local.example." },
      { status: 500 },
    );
  }

  const now = Date.now();
  const expireTime = new Date(now + 30 * 60 * 1000).toISOString(); // 30 min total
  const newSessionExpireTime = new Date(now + 2 * 60 * 1000).toISOString(); // 2 min to start

  // Preferred path: official SDK.
  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: "v1alpha" },
    });

    const token = await ai.authTokens.create({
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime,
      },
    });

    if (token?.name) {
      return NextResponse.json({ token: token.name, model });
    }
  } catch (err) {
    // Fall through to the manual fetch fallback below.
    console.warn("[live-token] SDK token creation failed, trying fetch:", err);
  }

  // Fallback: manual REST call to the v1alpha auth_tokens endpoint.
  try {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1alpha/auth_tokens",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          uses: 1,
          expireTime,
          newSessionExpireTime,
        }),
      },
    );

    if (!res.ok) {
      const detail = await res.text();
      return NextResponse.json(
        { error: `יצירת token נכשלה (${res.status}): ${detail}` },
        { status: 502 },
      );
    }

    const data = (await res.json()) as { name?: string };
    if (!data.name) {
      return NextResponse.json(
        { error: "התקבלה תשובה ללא token." },
        { status: 502 },
      );
    }

    return NextResponse.json({ token: data.name, model });
  } catch (err) {
    return NextResponse.json(
      { error: `שגיאה ביצירת token: ${(err as Error).message}` },
      { status: 500 },
    );
  }
}
