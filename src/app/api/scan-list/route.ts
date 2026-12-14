import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/server';
import { unauthorized } from '@/lib/api/errors';
import {
  normalizeVisionItems,
  normalizeVisionMeals,
  normalizeVisionNote,
  type ScanMode,
} from '@/lib/list-scanner';
import { sanitizeScanHints } from '@/lib/scan-memory';

export const maxDuration = 30;

const MAX_BASE64_LENGTH = 7_500_000; // ~5.5MB image cap
const STATIC_GEMINI_FLASH_MODELS = [
  'gemini-3.8-flash',
  'gemini-flash-latest',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
];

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
  raw_lines?: string[];
  items?: RawVisionItem[];
  meals?: RawVisionMeal[];
  title?: string | null;
  content?: string | null;
  note?: { title?: string | null; content?: string | null };
}

const HANDWRITING_TIPS = [
  'Handwriting reading tips:',
  '- Work line by line. Where letters are ambiguous (a/o, u/n, r/v, l/1, 0/O, 5/S, cursive joins), pick the reading that makes a real, plausible word for this kind of page.',
  '- Never merge two written lines into one or split one line into two.',
  '- If a word is hard to read, give your best guess instead of dropping the line. Only skip text that is crossed out.',
  '- Keep the writer\'s own words and local names (English, Swahili or Sheng); do not translate or swap in synonyms.',
].join('\n');

function buildVocabularyHint(hints: string[]): string {
  if (hints.length === 0) return '';
  return [
    'Words this household often writes (from their own lists and past corrections):',
    JSON.stringify(hints),
    'When a handwritten word closely matches one of these, use that exact spelling. Do NOT add any of these words unless they are actually written on the page.',
  ].join('\n');
}

function buildExtractionPrompt(mode: ScanMode, weekStartIso?: string, hints: string[] = []): string {
  return [buildBasePrompt(mode, weekStartIso), HANDWRITING_TIPS, buildVocabularyHint(hints)]
    .filter(Boolean)
    .join('\n\n');
}

function buildBasePrompt(mode: ScanMode, weekStartIso?: string): string {
  if (mode === 'meals') {
    const weekHint = weekStartIso
      ? `The current timetable week starts on Monday ${weekStartIso}. If the schedule lists weekdays (Monday..Sunday or Mon..Sun) OR numbered days (Day 1..Day 7, where Day 1 = Monday), put the weekday or day label in day_of_week and compute plan_date from Monday ${weekStartIso}. If an explicit calendar date is written, put it in plan_date (YYYY-MM-DD).`
      : 'If weekdays (Monday..Sunday) or numbered days (Day 1..Day 7) are written, put them in day_of_week. If explicit dates are written, put them in plan_date (YYYY-MM-DD).';

    return [
      'You are an expert handwriting and table reader transcribing a photo or screenshot of a meal timetable / weekly menu (including day-shift and night-shift schedules).',
      weekHint,
      'Process:',
      '1. First carefully read every line or table row in raw_lines.',
      '2. Then map them into structured meals.',
      'Rules:',
      '- Read cursive, slanted, shadowed handwriting, or tabular screenshots carefully, including East African / Kenyan dishes (e.g. Ugali, Sukuma, Chapati, Pilau, Githeri, Mukimo, Nduma, Kamande, Waru, Wimbi, Nyama Choma, Ndengu, Maharagwe, Matoke, Mandazi, Chai, Uji, Omena, Samaki, Viazi Karai).',
      '- Ignore crossed-out dishes and decorative page headers.',
      '- Map each meal slot to one of: breakfast, brunch, buffer (for Midday / Afternoon Buffer), lunch, supper (for dinner / Evening Main Supper), snack, prep, pre-shift, mid-shift, night buffer, post-shift, wake-up.',
      '- If the timetable includes a "Cooking & Leftover Plan" or batch prep column/note for a day, attach that note to the notes field of the main cooked meal for that day.',
      '- If a meal is marked as leftover, reheated, or finish batch, set is_leftover to true. If marked eat out / restaurant / takeaway, set is_eating_out to true.',
      '- Return STRICT JSON ONLY matching: {"raw_lines":["..."],"meals":[{"day_of_week":"monday","plan_date":"YYYY-MM-DD","meal_type":"supper","title":"string","notes":"string","is_leftover":false,"is_eating_out":false}]}',
    ].join('\n');
  }

  if (mode === 'notes') {
    return [
      'You are an expert handwriting reader transcribing a photo of a handwritten or printed personal note, notebook page, journal entry, recipe, or reminder.',
      'Rules:',
      '- Transcribe the handwriting accurately and faithfully, reading through uneven lighting or notebook lines while keeping the author wording intact.',
      '- Preserve paragraph breaks, numbered items, and bullet lists using clean newline formatting.',
      '- Ignore completely crossed-out words.',
      '- If the page has a heading at the top, put it in title; otherwise generate a concise 2-6 word title summarizing the note.',
      '- Return STRICT JSON ONLY matching: {"title":"string","content":"string"}',
    ].join('\n');
  }

  const modeHint =
    mode === 'budget'
      ? 'This is a budget / cost estimate list. Extract written prices into unit_cost (numeric, no currency symbols) and multiplier counts into numeric_qty (default 1).'
      : mode === 'restock'
        ? 'This is a household grocery / restock list. Assign each item the closest category from: produce, fridge, pantry, household, snacks, personal.'
        : 'This is a quick shopping / errand / gift list. Extract each item title cleanly along with any written measurement/quantity or price.';

  return [
    'You are an expert handwriting reader transcribing a photo of a handwritten or printed list on notebook paper or receipts.',
    modeHint,
    'Process:',
    '1. First transcribe every visible list line accurately into raw_lines.',
    '2. Then convert each line into a clean structured item.',
    'Rules:',
    '- Read cursive, messy, or shadowed handwriting carefully, including East African / Kenyan everyday items (e.g. Sukuma, Unga, Nduma, Kamande, Wimbi, Ndengu, Nyanya, Kitunguu, Maziwa, Mayai, Mkate, Omena, Pork, Chicken, Cabbage, Avocado, Bananas, Veggies, Rice, Bread, Eggs, Royco, Mafuta, Sabuni, Tissue, Towel, KSh, /=).',
    '- Ignore crossed-out lines, printed calendar strips at the top of diaries, page headers (like "Shopping list"), dates, and page totals/sums.',
    '- Keep items that have a checkmark/tick next to them (just strip the tick symbol).',
    '- IMPORTANT: When a line is written as "Item - 70" or "Bread - 70" or "Rice - 360" with a bare number and NO unit (no kg/g/L/pcs/rolls), that number is a price: put ONLY the item name in title ("Bread"), put 70 in unit_cost, and leave quantity as "" (empty string).',
    '- Put measurements WITH units like "2kg", "250g", "4 rolls", "2L", "1 tray", "3 pcs" in quantity (empty string if none).',
    '- Keep item titles concise and cleanly capitalized (max 100 chars), with no trailing dashes or numbers.',
    '- Return STRICT JSON ONLY matching: {"raw_lines":["..."],"items":[{"title":"string","quantity":"string","unit_cost":0,"numeric_qty":1,"category":"produce|fridge|pantry|household|snacks|personal"}]}',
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

/**
 * Dynamically discovers active Gemini Flash vision models from Google's ListModels API
 * if all static model aliases ever return 404 due to future deprecations.
 */
async function discoverLiveGeminiFlashModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
      method: 'GET',
      headers: {
        'x-goog-api-key': apiKey,
      },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      models?: Array<{
        name?: string;
        supportedGenerationMethods?: string[];
      }>;
    };

    const candidates = (data.models || [])
      .filter((m) => {
        const name = (m.name || '').toLowerCase();
        const methods = m.supportedGenerationMethods || [];
        return (
          methods.includes('generateContent') &&
          name.includes('gemini') &&
          name.includes('flash') &&
          !name.includes('tts') &&
          !name.includes('audio') &&
          !name.includes('image') &&
          !name.includes('embedding') &&
          !name.includes('2.0') &&
          !name.includes('1.5')
        );
      })
      .map((m) => (m.name || '').replace(/^models\//, ''))
      .filter(Boolean);

    // Prefer highest version numbers first, non-lite before lite
    candidates.sort((a, b) => {
      const verA = parseFloat(a.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] || '0');
      const verB = parseFloat(b.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] || '0');
      if (verB !== verA) return verB - verA;
      const liteA = a.includes('lite') ? 1 : 0;
      const liteB = b.includes('lite') ? 1 : 0;
      return liteA - liteB;
    });

    return candidates.slice(0, 3);
  } catch {
    return [];
  }
}

async function callGeminiModel(
  apiKey: string,
  model: string,
  imageBase64: string,
  mimeType: string,
  promptText: string,
  useHighMediaRes: boolean
): Promise<{ ok: boolean; status: number; payload: RawVisionPayload | null; errorMsg: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const generationConfig: Record<string, unknown> = {
    temperature: 0.1,
    responseMimeType: 'application/json',
  };
  if (useHighMediaRes) {
    generationConfig.mediaResolution = 'MEDIA_RESOLUTION_HIGH';
  }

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
            { text: promptText },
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
    return {
      ok: false,
      status: res.status,
      payload: null,
      errorMsg: sanitizeErrorSnippet(apiMsg),
    };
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
  if (!parsed) {
    return {
      ok: false,
      status: 200,
      payload: null,
      errorMsg: 'Returned unreadable JSON output.',
    };
  }

  return { ok: true, status: 200, payload: parsed, errorMsg: '' };
}

async function scanWithGemini(
  apiKey: string,
  imageBase64: string,
  mimeType: string,
  mode: ScanMode,
  weekStartIso?: string,
  hints: string[] = []
): Promise<{ payload: RawVisionPayload | null; modelUsed?: string; errorReason?: string }> {
  const promptText = buildExtractionPrompt(mode, weekStartIso, hints);
  const tried = new Set<string>();
  const errors: string[] = [];

  const tryModels = async (models: string[]) => {
    for (const model of models) {
      if (tried.has(model)) continue;
      tried.add(model);

      try {
        let attempt = await callGeminiModel(apiKey, model, imageBase64, mimeType, promptText, true);

        // If a model rejects mediaResolution (HTTP 400 mentioning mediaResolution / Unknown name), retry cleanly without it
        if (
          !attempt.ok &&
          attempt.status === 400 &&
          /media.?resolution|unknown name|generation_config/i.test(attempt.errorMsg)
        ) {
          attempt = await callGeminiModel(apiKey, model, imageBase64, mimeType, promptText, false);
        }

        if (attempt.ok && attempt.payload) {
          return { payload: attempt.payload, modelUsed: model };
        }

        const msg = `${model} (${attempt.status}): ${attempt.errorMsg || 'failed'}`;
        errors.push(msg);
        console.warn('[scan-list] Gemini attempt failed:', msg);

        // Stop immediately on invalid/unauthorized API key
        if (
          attempt.status === 401 ||
          attempt.status === 403 ||
          (attempt.status === 400 && /api key/i.test(attempt.errorMsg))
        ) {
          return { payload: null, stopEarly: true };
        }
      } catch (err: unknown) {
        const msg = `${model}: ${
          err instanceof Error ? sanitizeErrorSnippet(err.message) : 'network error'
        }`;
        errors.push(msg);
        console.warn('[scan-list] Gemini network error:', msg);
      }
    }
    return { payload: null, stopEarly: false };
  };

  // 1. Try current static Gemini Flash models
  const firstPass = await tryModels(STATIC_GEMINI_FLASH_MODELS);
  if (firstPass.payload) {
    return { payload: firstPass.payload, modelUsed: firstPass.modelUsed };
  }

  // 2. If not an auth error, dynamically discover live Flash models from Google's API
  if (!firstPass.stopEarly) {
    const discovered = await discoverLiveGeminiFlashModels(apiKey);
    const freshModels = discovered.filter((m) => !tried.has(m));
    if (freshModels.length > 0) {
      const secondPass = await tryModels(freshModels);
      if (secondPass.payload) {
        return { payload: secondPass.payload, modelUsed: secondPass.modelUsed };
      }
    }
  }

  return {
    payload: null,
    errorReason: errors[0] || 'Gemini Vision did not return a valid response.',
  };
}

async function scanWithOpenAI(
  apiKey: string,
  imageBase64: string,
  mimeType: string,
  mode: ScanMode,
  weekStartIso?: string,
  hints: string[] = []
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
              { type: 'text', text: buildExtractionPrompt(mode, weekStartIso, hints) },
              {
                type: 'image_url',
                image_url: {
                  url: `data:${mimeType};base64,${imageBase64}`,
                  detail: 'high',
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
    hints?: unknown;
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

  const hints = sanitizeScanHints(body.hints);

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
      const geminiRes = await scanWithGemini(geminiKey, imageBase64, mimeType, mode, weekStartIso, hints);
      payload = geminiRes.payload;
      errorReason = geminiRes.errorReason;
    }

    if (!payload && openaiKey) {
      const openaiRes = await scanWithOpenAI(openaiKey, imageBase64, mimeType, mode, weekStartIso, hints);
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
