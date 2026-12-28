const GEMINI_REST_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

const FALLBACK_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
  'gemini-3-pro-preview',
] as const;

interface VercelRequestLike {
  method?: string;
  body?: {
    parts?: unknown[];
    expectJson?: boolean;
    systemInstruction?: string;
    preferredModel?: string;
  };
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (data: unknown) => void;
  setHeader: (name: string, value: string) => void;
  end: () => void;
}

interface GeminiRestPayload {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: {
    code?: number;
    status?: string;
    message?: string;
  };
}

function isTransientError(code?: number, message = ''): boolean {
  const upper = message.toUpperCase();
  return (
    code === 429 ||
    code === 500 ||
    code === 502 ||
    code === 503 ||
    code === 504 ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('OVERLOADED') ||
    upper.includes('RATE_LIMIT')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike
): Promise<void> {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const apiKey = (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.VITE_GEMINI_API_KEY ||
    ''
  ).trim();
  if (!apiKey) {
    res.status(503).json({
      error:
        'Máy chủ AI đang tạm bảo trì hoặc chưa được cấu hình biến môi trường GEMINI_API_KEY trên Vercel (Project Settings → Environment Variables).',
    });
    return;
  }

  let parsedBody = req.body;
  if (typeof parsedBody === 'string') {
    try {
      parsedBody = JSON.parse(parsedBody) as VercelRequestLike['body'];
    } catch {
      parsedBody = undefined;
    }
  }

  const { parts, expectJson, systemInstruction, preferredModel } = parsedBody ?? {};
  if (!Array.isArray(parts) || parts.length === 0) {
    res.status(400).json({ error: 'Thiếu nội dung gửi tới trợ lý AI.' });
    return;
  }

  const validPreferred = FALLBACK_MODELS.find((m) => m === preferredModel);
  const chain = validPreferred
    ? [validPreferred, ...FALLBACK_MODELS.filter((m) => m !== validPreferred)]
    : [...FALLBACK_MODELS];

  const attemptErrors: string[] = [];
  let sawTransient = false;

  for (let pass = 0; pass < 2; pass += 1) {
    if (pass > 0) {
      if (!sawTransient) break;
      await sleep(1800);
    }

    for (const model of chain) {
      try {
        const endpoint = `${GEMINI_REST_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const body: Record<string, unknown> = {
          contents: [{ role: 'user', parts }],
        };

        if (typeof systemInstruction === 'string' && systemInstruction.trim()) {
          body.systemInstruction = { parts: [{ text: systemInstruction }] };
        }

        if (expectJson) {
          body.generationConfig = { responseMimeType: 'application/json' };
        }

        const upstream = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });

        const payload = (await upstream.json().catch(() => null)) as GeminiRestPayload | null;

        if (!upstream.ok) {
          const errCode = payload?.error?.code ?? upstream.status;
          const errStatus = payload?.error?.status || upstream.statusText || 'API_ERROR';
          const errMessage = payload?.error?.message || `HTTP ${upstream.status}`;
          if (isTransientError(errCode, `${errStatus} ${errMessage}`)) {
            sawTransient = true;
          }
          throw new Error(`[${model}] ${errCode} ${errStatus}: ${errMessage}`);
        }

        const text = payload?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || '')
          .join('')
          .trim();

        if (!text) {
          throw new Error(`[${model}] trả về phản hồi rỗng.`);
        }

        res.status(200).json({ text, modelUsed: model });
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (isTransientError(undefined, msg)) {
          sawTransient = true;
        }
        attemptErrors.push(msg);
      }
    }
  }

  res.status(502).json({
    error: attemptErrors[attemptErrors.length - 1] || 'Không nhận được phản hồi từ Gemini API.',
  });
}
