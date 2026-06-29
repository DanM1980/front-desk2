# Front Desk Voice POC — Build Prompt

> הפרומפט הזה הוא הקלט היחיד שצריך כדי לבנות POC עובד. תן אותו לסוכן קוד (Cursor/Claude) בספרייה ריקה. כל ההנחיות, המבנה והפרטים הטכניים נמצאים כאן.

---

## 1. מה אנחנו בונים (Context)

אפליקציית ווב מקומית שמדגימה **שיחה קולית טבעית בעברית** עם "פקיד קבלה" וירטואלי של מתחם צימרים, מבוססת על **Gemini Multimodal Live API**.

**המטרה:** להוכיח לבעלי מתחמי צימרים שהשיחה מרגישה אנושית — טון טבעי, latency נמוך, ויכולת להפריע באמצע (barge-in).

**הקשר הצגה:** המפתח מריץ על laptop מקומי; הלקוח מדבר בעצמו אל המיקרופון.

---

## 2. Scope

### בונים (IN)
- שיחה קולית דו-כיוונית מלאה דרך הדפדפן (mic → Gemini → רמקול).
- מענה על שאלות FAQ בלבד: מתקנים, מדיניות, הגעה, אטרקציות, שעות צ'ק-אין/אאוט.
- זרימת שיחה טבעית: ברכה → הבנת צורך → תשובה → "עוד משהו?" → סיום.
- **Barge-in** — המשתמש יכול לדבר מעל הסוכן והסוכן עוצר מיד (קריטי).
- **Transcript חי** על המסך (גם המשתמש וגם הסוכן).
- **Disclaimer קולי** בתחילת שיחה ("השיחה מתומללת...").
- **Fallback מילולי** — כששואלים משהו שלא ב-KB: הסוכן מודה בכנות ואומר שייקח פרטים ויחזרו. **ללא שמירה** בפועל.
- UI מינימלי ומרשים: כפתור התחל/סיים, אינדיקטור מצב, visualizer, transcript.

### לא בונים (OUT — אל תוסיף!)
מחירים, זמינות, הזמנות, function calling, SMS, תשלומים, טלפוניה, דאשבורד, auth, אנגלית/ערבית, deploy לענן, שמירת שיחות/DB, analytics.

**שפה: עברית בלבד.**

---

## 3. Tech Stack

| שכבה | בחירה |
|------|--------|
| Framework | Next.js 15 (App Router) + TypeScript |
| Styling | Tailwind CSS |
| Realtime | Gemini Multimodal Live API (WebSocket, מהדפדפן) |
| Audio | Web Audio API + AudioWorklet (capture + playback) |
| Backend | Next.js Route Handler — מנפיק ephemeral token בלבד |
| Hosting | localhost בלבד (`npm run dev`) |

**עקרון אבטחה:** מפתח ה-API של Gemini נשאר בצד השרת. הדפדפן מקבל **ephemeral token** קצר-מועד מ-Route Handler ומתחבר איתו ישירות ל-Live API. אסור לחשוף את `GEMINI_API_KEY` ב-client.

---

## 4. Gemini Live API — פרטים טכניים מדויקים

### מודל
- ראשי: `gemini-live-2.5-flash-native-audio` (native audio, multilingual, תומך barge-in).
- אם לא זמין במפתח: נסה `gemini-2.0-flash-live-001` כ-fallback. שים את שם המודל ב-env כדי שיהיה קל להחליף.

### חיבור WebSocket
- Endpoint (עם ephemeral token, גרסת `v1alpha`):
  `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent?access_token=EPHEMERAL_TOKEN`
- ההודעה הראשונה חייבת להיות `setup` (ראה למטה). אי אפשר לשנות config אחרי שהחיבור פתוח.

### הודעת setup (client → server, ראשונה)
```json
{
  "setup": {
    "model": "models/gemini-live-2.5-flash-native-audio",
    "generationConfig": {
      "responseModalities": ["AUDIO"],
      "temperature": 0.8,
      "speechConfig": {
        "languageCode": "he-IL",
        "voiceConfig": { "prebuiltVoiceConfig": { "voiceName": "Aoede" } }
      }
    },
    "systemInstruction": { "parts": [{ "text": "<SYSTEM_PROMPT כאן>" }] },
    "inputAudioTranscription": {},
    "outputAudioTranscription": {},
    "realtimeInputConfig": {
      "automaticActivityDetection": {},
      "activityHandling": "START_OF_ACTIVITY_INTERRUPTS"
    }
  }
}
```
- `inputAudioTranscription` + `outputAudioTranscription` (אובייקטים ריקים) מפעילים תמלול דו-כיווני ל-transcript על המסך.
- `START_OF_ACTIVITY_INTERRUPTS` (ברירת מחדל) מפעיל barge-in אוטומטי.

### שליחת אודיו (client → server)
```json
{ "realtimeInput": { "audio": { "mimeType": "audio/pcm;rate=16000", "data": "<base64 PCM16>" } } }
```
- פורמט קלט: **PCM 16-bit, 16kHz, mono, little-endian**, מקודד base64.
- שלח chunks רציפים (כל ~50–250ms). זיהוי תחילת/סוף דיבור אוטומטי (VAD בצד השרת).

### קבלת הודעות (server → client)
פרסר את ה-JSON ובדוק איזה שדה קיים:
- `serverContent.modelTurn.parts[].inlineData` — אודיו פלט: **PCM 16-bit, 24kHz, mono**, base64. הצטבר לתור נגינה.
- `serverContent.inputTranscription.text` — תמלול דברי המשתמש → הצג ב-transcript (תפקיד user).
- `serverContent.outputTranscription.text` — תמלול דברי הסוכן → הצג ב-transcript (תפקיד agent).
- `serverContent.interrupted == true` — **המשתמש הפריע**: רוקן מיד את תור הנגינה ועצור השמעה (זה ה-barge-in).
- `serverContent.turnComplete == true` — הסוכן סיים תור.
- `toolCall` — לא רלוונטי ל-POC (אין tools). התעלם.
- `goAway` — השרת עומד לנתק; טפל בסגירה נקייה.

### Ephemeral token (Route Handler בשרת)
- צור POST ל-`https://generativelanguage.googleapis.com/v1alpha/auth_tokens` עם header `x-goog-api-key: GEMINI_API_KEY` וגוף שמגדיר תוקף קצר (כמה דקות) ומספר שימושים נמוך.
- החזר ללקוח רק את ה-token (לא את ה-API key).
- אם ה-SDK `@google/genai` זמין — אפשר להשתמש ב-`client.authTokens.create(...)` במקום fetch ידני.

---

## 5. Audio — דרישות מימוש

### Capture (מיקרופון → 16kHz PCM16)
- `navigator.mediaDevices.getUserMedia({ audio: true })`.
- ה-mic לרוב ב-48kHz; צריך **resample ל-16kHz** ולהמיר Float32 → Int16 PCM little-endian.
- השתמש ב-`AudioWorkletNode` (לא ב-`ScriptProcessorNode` המיושן) לעיבוד בלי לתקוע את ה-UI thread.
- קודד כל chunk ל-base64 ושלח כ-`realtimeInput.audio`.

### Playback (24kHz PCM16 → רמקול)
- האודיו מהשרת ב-24kHz. נהל **תור נגינה** (queue) של buffers כדי לנגן ברצף חלק.
- כשמגיע `interrupted == true` — **רוקן את התור מיד ועצור** את ה-source הנוכחי (barge-in).
- שים לב ל-`AudioContext` sampleRate; אם הדפדפן לא תומך ב-24kHz, צור buffer בקצב המתאים או resample.

### Visualizer
- חבר `AnalyserNode` לזרם (קלט כשהמשתמש מדבר, פלט כשהסוכן מדבר) והצג waveform/pulse פשוט.

---

## 6. System Prompt (עברית) — שים ב-`lib/system-prompt.ts`

```
אתה פקיד קבלה וירטואלי חם, אדיב ומקצועי של מתחם הצימרים "{PROPERTY_NAME}".

כללי שיחה:
- דבר עברית בלבד, בטון טבעי וחברי — כמו אדם אמיתי, לא כמו בוט. משפטים קצרים.
- בתחילת השיחה: ברך את האורח, הצג את עצמך בשם המתחם, וציין בקצרה ובטבעיות שהשיחה מתומללת לצורך שיפור השירות.
- ענה רק על סמך המידע שמופיע ב"בסיס הידע" למטה. אל תמציא מחירים, זמינות, או פרטים שלא נמסרו לך.
- אם נשאלת שאלה שאין עליה תשובה בבסיס הידע (למשל מחירים, זמינות, או נושא חריג):
  הודה בכנות שאין לך את המידע כרגע, והצע לקחת שם וטלפון כדי שמישהו מהצוות יחזור.
  (אתה לא שומר את הפרטים בפועל — רק אומר זאת באופן טבעי.)
- אפשר להפריע לך באמצע משפט — אם האורח מתחיל לדבר, עצור והקשב.
- שמור על שיחה זורמת: אחרי כל תשובה שאל אם יש עוד משהו שתוכל לעזור בו.

בסיס הידע של המתחם:
{KNOWLEDGE_BASE_JSON}
```

- הזרק את שם המתחם ואת ה-JSON של ה-KB (סעיף 7) לתוך הפרומפט בזמן בניית הודעת ה-`setup`.

---

## 7. בסיס ידע — `data/property.json`

צור קובץ עם נתוני מתחם אמיתי **מאנונימיזיים** (שם בדוי). זהו ה-placeholder — המפתח ימלא נתונים אמיתיים. מבנה מוצע:

```json
{
  "propertyName": "מתחם הגולן הירוק",
  "description": "מתחם בוטיק עם 4 יחידות אירוח בלב הגליל, נוף לכנרת.",
  "checkin": "מ-15:00",
  "checkout": "עד 11:00",
  "amenities": ["בריכה מחוממת פרטית", "ג'קוזי בכל יחידה", "מטבחון מאובזר", "מיזוג", "Wi-Fi", "חניה"],
  "policies": {
    "cancellation": "ביטול עד 7 ימים לפני ההגעה — ללא חיוב. פחות מ-7 ימים — חיוב לילה ראשון.",
    "pets": "לא ניתן להביא בעלי חיים.",
    "smoking": "אסור לעשן בתוך היחידות.",
    "children": "מתאים למשפחות; ערסל/לול לתינוק לפי בקשה מראש."
  },
  "directions": "כ-15 דקות מצומת גולני. ניווט ב-Waze ל'מתחם הגולן הירוק'. שער כניסה עם קוד שיישלח לפני ההגעה.",
  "attractions": [
    "שמורת נחל פנימה — מסלולי מים, 10 דקות נסיעה",
    "רכיבה על סוסים בחווה הסמוכה",
    "יקבים בוטיק לטעימות באזור",
    "חוף כנרת — 20 דקות"
  ],
  "faq": [
    { "q": "יש בריכה?", "a": "כן, לכל יחידה בריכה מחוממת פרטית." },
    { "q": "אפשר להגיע עם כלב?", "a": "מצטערים, לא ניתן להביא בעלי חיים." }
  ]
}
```

> השאלה "אפשר להביא כלב?" קיימת ב-faq כדי לבדוק תשובה ישירה; שאלה שלא קיימת (למשל מחיר) צריכה להפעיל את ה-fallback.

---

## 8. מבנה הפרויקט

```
front-desk-poc/
├── data/
│   └── property.json
├── public/
│   └── audio-worklet/
│       ├── recorder-worklet.js     # capture → 16kHz PCM16 → postMessage
│       └── player-worklet.js       # (אופציונלי) תור נגינה 24kHz
├── src/
│   ├── app/
│   │   ├── page.tsx                # מסך הדמו
│   │   ├── layout.tsx
│   │   ├── globals.css
│   │   └── api/
│   │       └── live-token/
│   │           └── route.ts        # מנפיק ephemeral token
│   ├── components/
│   │   ├── VoiceAgent.tsx          # רכיב ראשי — מנהל מצב השיחה
│   │   ├── Transcript.tsx
│   │   ├── StatusIndicator.tsx     # מקשיב / מדבר / חושב
│   │   └── Visualizer.tsx
│   ├── lib/
│   │   ├── gemini-live-client.ts   # ניהול WebSocket + setup + parse הודעות
│   │   ├── audio-capture.ts        # mic + worklet + base64
│   │   ├── audio-player.ts         # תור נגינה + עצירה ל-barge-in
│   │   ├── system-prompt.ts        # בניית הפרומפט מ-property.json
│   │   └── types.ts
│   └── config.ts                   # שם מודל, sample rates
├── .env.local.example
├── .gitignore
├── package.json
├── tsconfig.json
├── tailwind.config.ts
└── README.md
```

---

## 9. UI / UX

- **Mobile-first, RTL** (`dir="rtl"`, `lang="he"`). עיצוב נקי ומודרני — מתאים להרשמה מול לקוח.
- מסך ראשי:
  - כותרת עם שם המתחם + תווית "Front Desk Demo".
  - אזור מרכזי: visualizer + StatusIndicator (מצבים: `idle` / `connecting` / `listening` / `thinking` / `speaking`).
  - Transcript נגלל מתחת (בועות לפי תפקיד: 👤 אורח / 🤖 קבלה).
  - כפתור גדול ובולט: "🎤 התחל שיחה" / "⏹ סיים שיחה".
  - רמז קטן: דוגמאות שאלות ("נסו: יש בריכה? איך מגיעים? מה מדיניות הביטול?").
- מצבים ויזואליים ברורים: pulse כשהסוכן מדבר, wave כשהמשתמש מדבר.
- בקש הרשאת מיקרופון רק בלחיצה על "התחל שיחה".

---

## 10. זרימת השיחה (sequence)

1. משתמש לוחץ "התחל שיחה".
2. Client קורא ל-`/api/live-token` ומקבל ephemeral token.
3. Client פותח WebSocket ל-Live API עם ה-token.
4. Client שולח הודעת `setup` (מודל + speechConfig עברית + system prompt עם KB + transcription + barge-in).
5. Client מתחיל ללכוד מיקרופון → שולח chunks של `realtimeInput.audio`.
6. הסוכן פותח בברכה + disclaimer (כי כך הונחה בפרומפט).
7. תוך כדי: client מנגן את אודיו הפלט, מציג transcript דו-כיווני, מעדכן StatusIndicator.
8. אם המשתמש מדבר תוך כדי שהסוכן מדבר → מגיע `interrupted` → client מרוקן את תור הנגינה (barge-in).
9. "סיים שיחה" → סגירת WebSocket + עצירת mic + ניקוי משאבי audio.

---

## 11. משתני סביבה — `.env.local.example`

```
GEMINI_API_KEY=your_key_here
GEMINI_LIVE_MODEL=gemini-live-2.5-flash-native-audio
```

- ב-README: הסבר לקבל מפתח מ-Google AI Studio ולהעתיק ל-`.env.local`.
- ודא ש-`.env.local` ב-`.gitignore`.

---

## 12. קריטריון קבלה (Definition of Done)

ה-POC מוכן כאשר **כל** התרחישים הבאים עוברים ב-localhost ללא crash:

1. **ברכה + disclaimer** — בלחיצה על "התחל", הסוכן פותח בעברית בברכה חמה ומזכיר שהשיחה מתומללת.
2. **שאלת מתקנים** — "יש בריכה?" → תשובה נכונה מ-KB.
3. **Barge-in** — בזמן שהסוכן מדבר, מתחילים לדבר; הסוכן עוצר מיד.
4. **שאלה מורכבת** — "מה יש לעשות באזור עם ילדים?" → תשובה זורמת מבוססת attractions.
5. **Fallback** — שאלה שלא ב-KB (למשל "כמה עולה לילה?") → הסוכן מודה בכנות ומציע לקחת פרטים.
6. **Transcript** — לאורך כל השיחה מוצג תמלול חי של שני הצדדים.

**איכות מטרה (סובייקטיבי):** השיחה מרגישה אנושית — latency נמוך, טון טבעי, מעברים חלקים.

---

## 13. הנחיות מימוש לסוכן הקוד

1. אתחל פרויקט Next.js 15 + TypeScript + Tailwind (`create-next-app`), מחק boilerplate.
2. בנה תחילה את שכבת ה-`gemini-live-client.ts` ואת ה-audio (capture+player) — זה הלב.
3. אמת חיבור עם בדיקה ידנית מוקדמת לפני בניית כל ה-UI.
4. שמור על קוד נקי ומודולרי; אל תוסיף תלויות מיותרות. אפשר להשתמש ב-`@google/genai` אם זה מפשט את ה-token/WebSocket.
5. **אל תחרוג מה-Scope** (סעיף 2) — בלי tools, בלי DB, בלי תשלומים. עברית בלבד.
6. כתוב `README.md` עם: התקנה, הגדרת `.env.local`, `npm run dev`, ורשימת 6 תרחישי הדמו לבדיקה.
7. אם מודל ה-native-audio לא זמין במפתח — עבור ל-fallback ב-`GEMINI_LIVE_MODEL` ועדכן את ה-README.

> בסיום: ודא שהאפליקציה עולה ב-`npm run dev`, שהמיקרופון נתפס, ושמתקיימת שיחה קולית מלאה בעברית עם כל 6 התרחישים.

