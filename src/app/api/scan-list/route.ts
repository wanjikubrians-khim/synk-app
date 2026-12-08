import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/server';
import { unauthorized } from '@/lib/api/errors';
import {
  normalizeVisionItems,
  normalizeVisionMeals,
  normalizeVisionNote,
  type ScanMode,
} from '@/lib/list-scanner';

export const maxDuration = 30;

const MAX_BASE64_LENGTH = 7_500_000; // ~5.5MB image cap
const GEMINI_VISION_MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];

interface RawVisionItem {
  title?: string;
  quantity?: string | null;
  unit_cost?: number | string | null;
  numeric_qty?: number | string | null;
  category?: string | null;
}

interface RawVisionMeal {
  plan_date?: string | null;
  day_of_week?: string | null;
  meal_type?: string | null;
  title?: string;
  notes?: string | null;
  is_leftover?: boolean | null;
  is_eating_out?: boolean | null;
}

interface RawVisionPayload {
  items?: RawVisionItem[];
  meals?: RawVisionMeal[];
  title?: string | null;
  content?: string | null;
  note?: { title?: string | null; content?: string | null };
}

function buildExtractionPrompt(mode: ScanMode, weekStartIso?: string): string {
  if (mode === 'meals') {
    const weekHint = weekStartIso
      ? `The current timetable week starts on Monday ${weekStartIso}. If the handwritten schedule lists weekdays (Monday..Sunday or Mon..Sun), put the weekday name in day_of_week and compute plan_date from Monday ${weekStartIso}. If an explicit calendar date is written, put it in plan_date (YYYY-MM-DD).`
      : 'If weekdays (Monday..Sunday) are written, put the weekday name in day_of_week. If explicit dates are written, put them in plan_date (YYYY-MM-DD).';

    return [
      'You are reading a photo of a handwritten or printed meal timetable or weekly menu.',
      weekHint,
      'Rules:',
      '- Read cursive or messy handwriting carefully, including East African / Kenyan dishes (e.g. Ugali, Sukuma, Chapati, Pilau, Githeri, Mukimo, Nyama Choma, Ndengu, Maharagwe, Matoke, Mandazi, Chai, Uji, Omena, Samaki, Viazi Karai).',
      '- Ignore crossed-out dishes and decorative titles.',
      '- Map each meal slot to one of: breakfast, brunch, lunch, supper, snack, prep (use supper for dinner).',
      '- If a meal is marked as leftover or carryover, set is_leftover to true. If marked eat out / restaurant / takeaway, set is_eating_out to true.',
      '- Return STRICT JSON ONLY matching: {"meals":[{"day_of_week":"monday","plan_date":"YYYY-MM-DD","meal_type":"supper","title":"string","notes":"string","is_leftover":false,"is_eating_out":false}]}',
    ].join('\n');
  }

  if (mode === 'notes') {
    return [
      'You are reading a photo of a handwritten or printed personal note, notebook page, journal entry, recipe, or reminder.',
      'Rules:',
      '- Transcribe the handwriting accurately and faithfully, fixing only obvious OCR spacing issues while keeping the author wording intact.',
      '- Preserve paragraph breaks, numbered items, and bullet lists using clean newline formatting.',
      '- Ignore completely crossed-out words.',
      '- If the page has a heading at the top, put it in title; otherwise generate a concise 2-6 word title summarizing the note.',
      '- Return STRICT JSON ONLY matching: {"title":"string","content":"string"}',
    ].join('\n');
  }

  const modeHint =
    mode === 'budget'
      ? 'This is a budget / cost estimate list. Extract prices into unit_cost (numeric, no currency symbols) and count into numeric_qty (default 1).'
      : mode === 'restock'
        ? 'This is a household grocery / restock list. Assign each item the closest category from: produce, fridge, pantry, household, snacks, personal.'
        : 'This is a quick shopping / errand / gift list. Extract each item title and any written quantity.';

  return [
    'You are reading a photo of a handwritten or printed list.',
    modeHint,
    'Rules:',
    '- Read cursive or messy handwriting carefully, including East African / Kenyan everyday items (e.g. Sukuma, Unga, Ndengu, Nyanya, Kitunguu, Maziwa, Mayai, Mkate, Omena, Royco, Mafuta, Sabuni, Tissue, Towel, KSh, /=).',
    '- Ignore crossed-out items, page headers (like "Shopping list" or dates), and totals.',
    '- Keep item titles concise and cleanly capitalized (max 100 chars).',
    '- Put measurements like "2kg", "250g", "4 rolls", "2L", "1 tray", "3 pcs" in quantity (empty string if none).',
    '- Put numeric unit price in unit_cost (0 if no price written) and multiplier count in numeric_qty (1 if none).',
    '- Return STRICT JSON ONLY matching: {"items":[{"title":"string","quantity":"string","unit_cost":0,"numeric_qty":1,"category":"produce|fridge|pantry|household|snacks|personal"}]}',
  ].join('\n');
}

function extractJsonObject(text: string): RawVisionPayload | null {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try {
    return JSON.parse(cleaned) as RawVisionPayload;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as RawVisionPayload;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function sanitizeErrorSnippet(raw: string): string {
  return raw
    .replace(/AIza[0-9A-Za-z_-]+/g, '[redacted]')
    .replace(/AQ\.[0-9A-Za-z._-]+/g, '[redacted]')
    .replace(/sk-[0-9A-Za-z_-]+/g, '[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

async function scanWithGemini(
  apiKey: string,
  imageBase64: string,
  mimeType: string,
  mode: ScanMode,
  weekStartIso?: string
): Promise<{ payload: RawVisionPayload | null; errorReason?: string }> {
  let lastError = 'Gemini Vision did not return a valid response.';

  for (const model of GEMINI_VISION_MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const generationConfig: Record<string, unknown> = {
      temperature: 0.1,
      responseMimeType: 'application/json',
    };
    // Disable thinking tokens on 2.5 models for faster, direct JSON output
    if (model.startsWith('gemini-2.5')) {
      generationConfig.thinkingConfig = { thinkingBudget: 0 };
    }

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: buildExtractionPrompt(mode, weekStartIso) },
                {
                  inline_data: {
                    mime_type: mimeType,
                    data: imageBase64,
                  },
                },
              ],
            },
          ],
          generationConfig,
        }),
      });

      if (!res.ok) {
        let apiMsg = '';
        try {
          const errBody = (await res.json()) as { error?: { message?: string } };
          apiMsg = errBody?.error?.message || '';
        } catch {
          apiMsg = await res.text().catch(() => '');
        }
        const cleanMsg = sanitizeErrorSnippet(apiMsg);
        lastError = `Gemini (${model}) HTTP ${res.status}${cleanMsg ? `: ${cleanMsg}` : ''}`;
        console.warn('[scan-list] Gemini error:', lastError);

        // If the key itself is invalid/unauthorized, no need to retry other models
        if (res.status === 401 || (res.status === 400 && /api key/i.test(cleanMsg))) {
          return { payload: null, errorReason: lastError };
        }
        continue;
      }

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ text?: string; thought?: boolean }>;
          };
        }>;
      };

      const parts = data.candidates?.[0]?.content?.parts || [];
      const nonThoughtText = parts
        .filter((p) => !p.thought && typeof p.text === 'string')
        .map((p) => p.text)
        .join('\n')
        .trim();
      const fallbackText = parts
        .map((p) => (typeof p.text === 'string' ? p.text : ''))
        .join('\n')
        .trim();

      const parsed = extractJsonObject(nonThoughtText || fallbackText);
      if (parsed) {
        return { payload: parsed };
      }
      lastError = `Gemini (${model}) returned unreadable JSON output.`;
      console.warn('[scan-list]', lastError);
    } catch (err: unknown) {
      lastError = `Gemini (${model}) request failed: ${
        err instanceof Error ? sanitizeErrorSnippet(err.message) : 'network error'
      }`;
      console.warn('[scan-list]', lastError);
    }
  }

  return { payload: null, errorReason: lastError };
}

async function scanWithOpenAI(
  apiKey: string,
  imageBase64: string,
  mimeType: string,
  mode: ScanMode,
  weekStartIso?: string
): Promise<{ payload: RawVisionPayload | null; errorReason?: string }> {
  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: buildExtractionPrompt(mode, weekStartIso) },
              {
                type: 'image_url',
                image_url: {
                  url: `data:${mimeType};base64,${imageBase64}`,
                },
              },
            ],
          },
        ],
      }),
    });

    if (!res.ok) {
      const errText = sanitizeErrorSnippet(await res.text().catch(() => ''));
      const reason = `OpenAI HTTP ${res.status}${errText ? `: ${errText}` : ''}`;
      console.warn('[scan-list] OpenAI error:', reason);
      return { payload: null, errorReason: reason };
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content || '';
    const parsed = extractJsonObject(text);
    return parsed
      ? { payload: parsed }
      : { payload: null, errorReason: 'OpenAI returned unreadable JSON output.' };
  } catch (err: unknown) {
    return {
      payload: null,
      errorReason: `OpenAI request failed: ${
        err instanceof Error ? sanitizeErrorSnippet(err.message) : 'network error'
      }`,
    };
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return unauthorized();

  let body: {
    imageBase64?: string;
    mimeType?: string;
    mode?: string;
    weekStartIso?: string;
  };
  try {
    body = (await req.json()) as {
      imageBase64?: string;
      mimeType?: string;
      mode?: string;
      weekStartIso?: string;
    };
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
  const mimeType =
    typeof body.mimeType === 'string' && /^image\/(jpeg|jpg|png|webp|heic)$/i.test(body.mimeType)
      ? body.mimeType
      : 'image/jpeg';
  const mode: ScanMode =
    body.mode === 'restock' ||
    body.mode === 'budget' ||
    body.mode === 'meals' ||
    body.mode === 'notes'
      ? body.mode
      : 'shopping';
  const weekStartIso =
    typeof body.weekStartIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.weekStartIso)
      ? body.weekStartIso
      : undefined;

  if (!imageBase64 || imageBase64.length > MAX_BASE64_LENGTH) {
    return NextResponse.json(
      { error: 'Please provide a valid image under 5MB.' },
      { status: 400 }
    );
  }

  const geminiKey = (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    ''
  ).trim();
  const openaiKey = (process.env.OPENAI_API_KEY || '').trim();

  if (!geminiKey && !openaiKey) {
    return NextResponse.json({
      engine: 'fallback-local',
      needsLocalOcr: true,
      fallbackReason:
        'GEMINI_API_KEY is not active on this deployment yet. Redeploy in Vercel after saving the key.',
    });
  }

  try {
    let payload: RawVisionPayload | null = null;
    let errorReason: string | undefined;

    if (geminiKey) {
      const geminiRes = await scanWithGemini(geminiKey, imageBase64, mimeType, mode, weekStartIso);
      payload = geminiRes.payload;
      errorReason = geminiRes.errorReason;
    }

    if (!payload && openaiKey) {
      const openaiRes = await scanWithOpenAI(openaiKey, imageBase64, mimeType, mode, weekStartIso);
      payload = openaiRes.payload;
      if (!payload && openaiRes.errorReason) {
        errorReason = openaiRes.errorReason;
      }
    }

    if (!payload) {
      return NextResponse.json({
        engine: 'fallback-local',
        needsLocalOcr: true,
        fallbackReason: errorReason || 'Smart Vision could not read the image.',
      });
    }

    if (mode === 'meals') {
      const rawMeals = Array.isArray(payload.meals) ? payload.meals : [];
      return NextResponse.json({
        engine: 'vision-ai',
        meals: normalizeVisionMeals(rawMeals, weekStartIso),
      });
    }

    if (mode === 'notes') {
      const rawNote = payload.note || {
        title: payload.title,
        content: payload.content,
      };
      return NextResponse.json({
        engine: 'vision-ai',
        note: normalizeVisionNote(rawNote),
      });
    }

    const rawItems = Array.isArray(payload.items) ? payload.items : [];
    return NextResponse.json({
      engine: 'vision-ai',
      items: normalizeVisionItems(rawItems),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? sanitizeErrorSnippet(err.message) : 'Unexpected server error';
    console.warn('[scan-list] Unhandled error:', msg);
    return NextResponse.json({
      engine: 'fallback-local',
      needsLocalOcr: true,
      fallbackReason: `Smart Vision error: ${msg}`,
    });
  }
}
