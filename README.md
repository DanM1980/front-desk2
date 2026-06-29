# Front Desk Voice POC — פקיד קבלה וירטואלי בעברית

POC של **שיחה קולית טבעית בעברית** עם פקיד קבלה וירטואלי של מתחם צימרים, מבוסס על
**Gemini Multimodal Live API**. רץ מקומית בדפדפן: מיקרופון → Gemini → רמקול, עם
תמלול חי, ברכה + disclaimer, ו-barge-in (אפשר להפריע לסוכן באמצע).

> שפה: עברית בלבד. ללא מחירים/זמינות/הזמנות/DB — FAQ בלבד (ראה Scope ב-`BUILD_PROMPT.md`).

---

## דרישות מקדימות

- Node.js 20+ (נבדק על 22).
- מפתח API של Gemini מ-[Google AI Studio](https://aistudio.google.com/apikey).
- דפדפן מודרני (Chrome/Edge מומלצים — תמיכה מלאה ב-AudioWorklet).

## התקנה

```bash
npm install
```

## הגדרת מפתח

העתק את קובץ הדוגמה ומלא את המפתח שלך:

```bash
cp .env.local.example .env.local
```

ערוך את `.env.local`:

```
GEMINI_API_KEY=המפתח_שלך
GEMINI_LIVE_MODEL=gemini-2.5-flash-native-audio-latest
```

> `.env.local` כבר ב-`.gitignore`. המפתח **נשאר בצד השרת** — הדפדפן מקבל רק
> ephemeral token קצר-מועד מ-`/api/live-token`.

### בחירת מודל / אם המודל לא זמין במפתח

שמות המודלים משתנים עם הזמן. כדי לראות אילו מודלים זמינים במפתח שלך ותומכים
ב-Live (`bidiGenerateContent`), הרץ:

```bash
# החלף YOUR_KEY במפתח שלך
curl "https://generativelanguage.googleapis.com/v1beta/models?key=YOUR_KEY"
```

ובחר מודל שב-`supportedGenerationMethods` שלו מופיע `bidiGenerateContent`.
אופציות טובות (סוף 2025 / 2026):

```
GEMINI_LIVE_MODEL=gemini-2.5-flash-native-audio-latest
# או
GEMINI_LIVE_MODEL=gemini-2.5-flash-native-audio-preview-12-2025
# או
GEMINI_LIVE_MODEL=gemini-3.1-flash-live-preview
```

(אין צורך לשנות קוד — שם המודל נקרא מ-env. שנה ב-`.env.local` והפעל מחדש את השרת.)

## הרצה

```bash
npm run dev
```

פתח <http://localhost:3000>, לחץ **🎤 התחל שיחה**, אשר הרשאת מיקרופון, ודבר בעברית.

---

## ארכיטקטורה (בקצרה)

| קובץ | תפקיד |
|------|--------|
| `src/app/api/live-token/route.ts` | מנפיק ephemeral token (API key לא נחשף ל-client) |
| `src/lib/gemini-live-client.ts` | WebSocket + setup + פירוק הודעות (audio / transcript / interrupted) |
| `src/lib/audio-capture.ts` | מיקרופון → AudioWorklet → 16kHz PCM16 → base64 |
| `public/audio-worklet/recorder-worklet.js` | resample ל-16kHz + Float32→Int16 על thread נפרד |
| `src/lib/audio-player.ts` | תור נגינה ל-24kHz PCM16 + flush מיידי ל-barge-in |
| `src/lib/system-prompt.ts` | בניית system prompt בעברית מ-`data/property.json` |
| `src/components/VoiceAgent.tsx` | ניהול מצב השיחה + חיווט הכל יחד |
| `data/property.json` | בסיס הידע (placeholder — מלא נתונים אמיתיים) |

**זרימה:** התחל → קבלת token → WebSocket → setup (מודל + speechConfig עברית +
system prompt + transcription + barge-in) → שליחת chunks → נגינת פלט + תמלול חי.

---

## 6 תרחישי הדמו לבדיקה (Definition of Done)

הרץ ב-localhost וודא שכל אלה עוברים ללא crash:

1. **ברכה + disclaimer** — בלחיצה על "התחל", הסוכן פותח בעברית בברכה חמה ומזכיר
   בטבעיות שהשיחה מתומללת.
2. **שאלת מתקנים** — שאל "יש בריכה?" → תשובה נכונה מבסיס הידע.
3. **Barge-in** — בזמן שהסוכן מדבר, התחל לדבר; הסוכן עוצר מיד.
4. **שאלה מורכבת** — "מה יש לעשות באזור עם ילדים?" → תשובה זורמת מבוססת attractions.
5. **Fallback** — שאלה שלא בבסיס הידע (למשל "כמה עולה לילה?") → הסוכן מודה בכנות
   ומציע לקחת שם וטלפון (ללא שמירה בפועל).
6. **Transcript** — לאורך כל השיחה מוצג תמלול חי של שני הצדדים.

---

## עריכת בסיס הידע

ערוך את `data/property.json` (שם המתחם, מתקנים, מדיניות, הגעה, אטרקציות, FAQ).
השינוי נכנס לפרומפט אוטומטית בשיחה הבאה.

## פתרון תקלות

- **"GEMINI_API_KEY חסר"** — לא נוצר `.env.local`, או שהשרת לא הופעל מחדש אחרי יצירתו.
- **החיבור נסגר מיד / שגיאת token** — ייתכן שהמודל לא זמין במפתח; נסה את ה-fallback.
- **אין קול** — ודא שהדפדפן לא משתיק את הטאב, ושנתת הרשאת מיקרופון.
- **המיקרופון לא נתפס** — השתמש ב-Chrome/Edge; הרשאות מיקרופון נדרשות (localhost נחשב secure context).
