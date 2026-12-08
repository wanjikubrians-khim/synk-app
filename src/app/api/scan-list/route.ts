import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/server';
import { unauthorized } from '@/lib/api/errors';
import { normalizeVisionItems, type ScanMode } from '@/lib/list-scanner';

const MAX_BASE64_LENGTH = 7_500_000; // ~5.5MB image cap

interface RawVisionItem {
  title?: string;
  quantity?: string | null;
  unit_cost?: number | string | null;
  numeric_qty?: number | string | null;
  category?: string | null;
}

function buildExtractionPrompt(mode: ScanMode): string {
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
    '- Read cursive or messy handwriting carefully, including East African / Kenyan everyday items (e.g. Sukuma, Unga, Ndengu, Nyanya, Kitunguu, Maziwa, Mayai, Mkate, Omena, Royco, Mafuta, Sabuni, KSh, /=).',
    '- Ignore crossed-out items, page headers (like "Shopping list" or dates), and totals.',
    '- Keep item titles concise and cleanly capitalized (max 100 chars).',
    '- Put measurements like "2kg", "500g", "2L", "1 tray", "3 pcs" in quantity (empty string if none).',
    '- Put numeric unit price in unit_cost (0 if no price written) and multiplier count in numeric_qty (1 if none).',
    '- Return STRICT JSON ONLY matching: {"items":[{"title":"string","quantity":"string","unit_cost":0,"numeric_qty":1,"category":"produce|fridge|pantry|household|snacks|personal"}]}',
  ].join('\n');
}

function extractJsonObject(text: string): { items?: RawVisionItem[] } | null {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try {
    return JSON.parse(cleaned) as { items?: RawVisionItem[] };
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as { items?: RawVisionItem[] };
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function scanWithGemini(
  apiKey: string,
  imageBase64: string,
  mimeType: string,
  mode: ScanMode
): Promise<RawVisionItem[] | null> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: buildExtractionPrompt(mode) },
            {
              inline_data: {
                mime_type: mimeType,
                data: imageBase64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) return null;
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const parsed = extractJsonObject(text);
  return Array.isArray(parsed?.items) ? parsed.items : null;
}

async function scanWithOpenAI(
  apiKey: string,
  imageBase64: string,
  mimeType: string,
  mode: ScanMode
): Promise<RawVisionItem[] | null> {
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
            { type: 'text', text: buildExtractionPrompt(mode) },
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

  if (!res.ok) return null;
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content || '';
  const parsed = extractJsonObject(text);
  return Array.isArray(parsed?.items) ? parsed.items : null;
}

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return unauthorized();

  let body: { imageBase64?: string; mimeType?: string; mode?: string };
  try {
    body = (await req.json()) as { imageBase64?: string; mimeType?: string; mode?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
  const mimeType =
    typeof body.mimeType === 'string' && /^image\/(jpeg|jpg|png|webp|heic)$/i.test(body.mimeType)
      ? body.mimeType
      : 'image/jpeg';
  const mode: ScanMode =
    body.mode === 'restock' || body.mode === 'budget' ? body.mode : 'shopping';

  if (!imageBase64 || imageBase64.length > MAX_BASE64_LENGTH) {
    return NextResponse.json(
      { error: 'Please provide a valid image under 5MB.' },
      { status: 400 }
    );
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  if (!geminiKey && !openaiKey) {
    return NextResponse.json({ engine: 'fallback-local', needsLocalOcr: true });
  }

  try {
    let rawItems: RawVisionItem[] | null = null;
    if (geminiKey) {
      rawItems = await scanWithGemini(geminiKey, imageBase64, mimeType, mode);
    }
    if (!rawItems && openaiKey) {
      rawItems = await scanWithOpenAI(openaiKey, imageBase64, mimeType, mode);
    }

    if (!rawItems) {
      return NextResponse.json({ engine: 'fallback-local', needsLocalOcr: true });
    }

    return NextResponse.json({
      engine: 'vision-ai',
      items: normalizeVisionItems(rawItems),
    });
  } catch {
    return NextResponse.json({ engine: 'fallback-local', needsLocalOcr: true });
  }
}
