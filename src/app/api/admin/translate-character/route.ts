import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebaseAdmin';

async function verifyAdminEmail(req: NextRequest): Promise<{ authorized: boolean; email?: string }> {
  const adminEmailEnv = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!adminEmailEnv) {
    return { authorized: false };
  }

  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { authorized: false };
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    return { authorized: false };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(idToken, true);
    const userEmail = decoded.email?.trim().toLowerCase();
    if (userEmail && userEmail === adminEmailEnv) {
      return { authorized: true, email: userEmail };
    }
    return { authorized: false };
  } catch (err) {
    console.error('Admin token verification failed:', err);
    return { authorized: false };
  }
}

export async function POST(req: NextRequest) {
  try {
    const { authorized } = await verifyAdminEmail(req);
    if (!authorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const { name, tagline, tags, greeting, systemPrompt } = body;

    if (!name || !greeting || !systemPrompt) {
      return NextResponse.json({ error: 'Missing required character fields for translation' }, { status: 400 });
    }

    const defaultBaseUrl = (process.env.AI_API_BASE_URL || process.env.AI_BASE_URL || 'https://api.featherless.ai/v1').replace(/\/+$/, '');
    const defaultApiKey = process.env.AI_API_KEY || '';
    const primaryModel = process.env.AI_MODEL_NAME || 'zetasepic/Qwen2.5-72B-Instruct-abliterated';

    const prompt = `You are a professional translator and localization expert for adult 18+ interactive roleplay AI characters.
Translate the following Greek character details into English (en), Swedish (se), and German (de).
Maintain the exact atmospheric tone, adult persona nuance, and formatting (including markdown/asterisks like *actions*).

Input (Greek):
- Name: ${name}
- Tagline: ${tagline || ''}
- Tags: ${Array.isArray(tags) ? tags.join(', ') : (tags || '')}
- Greeting: ${greeting}
- System Prompt: ${systemPrompt}

Return ONLY a valid JSON object in this exact format, with no markdown code blocks around it if possible (or strictly parseable JSON).
IMPORTANT: Use the exact key "se" (NOT "sv") for Swedish:
{
  "en": {
    "name": "...",
    "tagline": "...",
    "tags": ["..."],
    "greeting": "...",
    "systemPrompt": "..."
  },
  "se": {
    "name": "...",
    "tagline": "...",
    "tags": ["..."],
    "greeting": "...",
    "systemPrompt": "..."
  },
  "de": {
    "name": "...",
    "tagline": "...",
    "tags": ["..."],
    "greeting": "...",
    "systemPrompt": "..."
  }
}`;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (defaultApiKey) {
      headers.Authorization = `Bearer ${defaultApiKey}`;
    }

    const aiRes = await fetch(`${defaultBaseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: primaryModel,
        messages: [
          { role: 'system', content: 'You output strictly valid JSON with no extra commentary.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.2,
        max_tokens: 1800,
      }),
    });

    if (!aiRes.ok) {
      const errText = await aiRes.text();
      console.error('AI translation API error:', errText);
      return NextResponse.json({ error: 'Failed to generate translations from AI model' }, { status: 502 });
    }

    const aiData = await aiRes.json();
    let content = aiData?.choices?.[0]?.message?.content || '';

    // Strip thinking blocks and markdown backticks
    content = content.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    let jsonStr = content;
    if (jsonStr.startsWith('```json')) {
      jsonStr = jsonStr.replace(/^```json\s*/, '').replace(/\s*```$/, '');
    } else if (jsonStr.startsWith('```')) {
      jsonStr = jsonStr.replace(/^```\s*/, '').replace(/\s*```$/, '');
    }

    const parsed = JSON.parse(jsonStr);
    const normalized: Record<string, any> =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? { ...parsed } : {};

    // Consistently expose Swedish translations under 'se' (falling back from 'sv' if the model used ISO code 'sv')
    if (normalized.sv && !normalized.se) {
      normalized.se = normalized.sv;
    } else if (normalized.sv && normalized.se) {
      const se = normalized.se;
      const sv = normalized.sv;
      const hasTags = (t: any) =>
        (Array.isArray(t) && t.length > 0) || (typeof t === 'string' && t.trim().length > 0);
      normalized.se = {
        ...sv,
        ...se,
        name: se.name || sv.name || '',
        tagline: se.tagline || sv.tagline || '',
        tags: hasTags(se.tags) ? se.tags : (sv.tags || []),
        greeting: se.greeting || sv.greeting || '',
        systemPrompt: se.systemPrompt || sv.systemPrompt || '',
      };
    }
    delete normalized.sv;

    return NextResponse.json(normalized);
  } catch (e) {
    console.error('Translate character error:', e);
    return NextResponse.json({ error: 'Internal server error during translation' }, { status: 500 });
  }
}
