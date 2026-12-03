/**
 * ============================================================================
 * HYBRID AI CLIENT (OpenRouter Free Multi-Key → Prepaid Gemini Fallback)
 * ============================================================================
 *
 * Strategy:
 *   1. For non-PII tasks (`allowFreeTier: true`, default):
 *      - Iterates through configured OpenRouter keys (`OPENROUTER_API_KEYS`,
 *        or `OPENROUTER_API_KEY` + `OPENROUTER_API_KEY_FALLBACK`).
 *      - Uses OpenRouter's native `models` fallback array with curated high-class
 *        free models + `openrouter/free` auto-router and a tight timeout so the
 *        CMS UI never hangs.
 *      - On HTTP 401/402/403/429/5xx, timeout, or invalid JSON (when `jsonMode`
 *        is enabled), rotates to the next OpenRouter key / model batch.
 *   2. Guaranteed fallback (and primary route when `allowFreeTier: false` for
 *      PII/confidential data like client leads):
 *      - Calls Prepaid Gemini API (`GEMINI_API_KEY`) using `gemini-2.5-flash`
 *        (with fallback to `gemini-2.5-flash-lite` if needed).
 *
 * Server-side only — API keys never leave the Node.js runtime.
 * ============================================================================
 */

export interface AiCompletionOptions {
  systemPrompt: string;
  userPrompt: string;
  /** Expect a JSON object response; triggers fallback if a provider returns malformed JSON. */
  jsonMode?: boolean;
  /** Default true. Set false for PII/confidential tasks to route straight to Prepaid Gemini. */
  allowFreeTier?: boolean;
  temperature?: number;
  maxTokens?: number;
  /** Per-attempt timeout for OpenRouter free tier (ms). Default 12000. */
  openRouterTimeoutMs?: number;
  /** Per-attempt timeout for Gemini fallback (ms). Default 20000. */
  geminiTimeoutMs?: number;
}

export interface AiCompletionResult<TJson = unknown> {
  text: string;
  json?: TJson;
  provider: 'openrouter' | 'gemini';
  model: string;
  keySlot?: number;
  fallbackUsed: boolean;
  attempts: number;
  latencyMs: number;
}

const DEFAULT_OPENROUTER_FREE_MODELS = [
  'nvidia/nemotron-3.5-super-vl:free',
  'baidu/ernie-5.5-flash-preview:free',
  'nvidia/nemotron-3-ultra-550b-a55b:free',
];

const SECONDARY_OPENROUTER_FREE_MODELS = [
  'google/gemma-4-31b-it:free',
  'google/gemma-4-26b-a4b-it:free',
  'openrouter/free',
];

function getOpenRouterKeys(): string[] {
  const keys: string[] = [];
  const multi = process.env.OPENROUTER_API_KEYS || '';
  for (const part of multi.split(',')) {
    const trimmed = part.trim();
    if (trimmed) keys.push(trimmed);
  }
  const single = (process.env.OPENROUTER_API_KEY || '').trim();
  if (single) keys.push(single);
  const fallback = (process.env.OPENROUTER_API_KEY_FALLBACK || '').trim();
  if (fallback) keys.push(fallback);

  return [...new Set(keys)];
}

function getOpenRouterModelBatches(): string[][] {
  const custom = (process.env.OPENROUTER_FREE_MODELS || '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);

  if (custom.length > 0) {
    // OpenRouter's `models` fallback array accepts up to 3 entries per call
    const batches: string[][] = [];
    for (let i = 0; i < custom.length; i += 3) {
      batches.push(custom.slice(i, i + 3));
    }
    if (!custom.includes('openrouter/free')) {
      batches.push(['openrouter/free']);
    }
    return batches;
  }

  return [DEFAULT_OPENROUTER_FREE_MODELS, SECONDARY_OPENROUTER_FREE_MODELS];
}

function getGeminiModels(): string[] {
  const configured = (process.env.GEMINI_MODEL || '').trim();
  const list = [configured || 'gemini-2.5-flash', 'gemini-2.5-flash-lite'];
  return [...new Set(list.filter(Boolean))];
}

/**
 * Extracts and parses a JSON object/array from an LLM response,
 * stripping optional markdown code fences or leading/trailing prose.
 */
export function extractJsonFromText<T = unknown>(raw: string): T | null {
  if (!raw || typeof raw !== 'string') return null;
  let cleaned = raw.trim();

  // Strip ```json ... ``` fences if present
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // Try extracting the outermost JSON object `{ ... }`
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callOpenRouter(params: {
  apiKey: string;
  models: string[];
  systemPrompt: string;
  userPrompt: string;
  jsonMode: boolean;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
}): Promise<{ text: string; model: string }> {
  const body: Record<string, unknown> = {
    model: params.models[0],
    models: params.models,
    route: 'fallback',
    // Disable hidden chain-of-thought reasoning on free models so tokens go directly to output (1-2s latency)
    reasoning: { enabled: false },
    messages: [
      { role: 'system', content: params.systemPrompt },
      { role: 'user', content: params.userPrompt },
    ],
    temperature: params.temperature,
    max_tokens: params.maxTokens,
  };

  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.NEXT_PUBLIC_SITE_URL || 'https://envintglobal.com',
      'X-Title': 'Envint CMS',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(params.timeoutMs),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`OpenRouter HTTP ${res.status}: ${errText.slice(0, 220)}`);
  }

  const data = (await res.json()) as {
    model?: string;
    choices?: Array<{ message?: { content?: string | null } }>;
    error?: { message?: string };
  };

  if (data.error?.message) {
    throw new Error(`OpenRouter error: ${data.error.message}`);
  }

  const content = data.choices?.[0]?.message?.content?.trim() || '';
  if (!content) {
    throw new Error('OpenRouter returned empty content');
  }

  return {
    text: content,
    model: data.model || params.models[0],
  };
}

async function callGemini(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  jsonMode: boolean;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
}): Promise<{ text: string; model: string }> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model
  )}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

  const generationConfig: Record<string, unknown> = {
    temperature: params.temperature,
    maxOutputTokens: params.maxTokens,
  };
  if (params.jsonMode) {
    generationConfig.responseMimeType = 'application/json';
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: params.systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: params.userPrompt }] }],
      generationConfig,
    }),
    signal: AbortSignal.timeout(params.timeoutMs),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini HTTP ${res.status}: ${errText.slice(0, 220)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
  };

  const text =
    data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('')
      .trim() || '';

  if (!text) {
    throw new Error(`Gemini returned empty content (${data.candidates?.[0]?.finishReason || 'unknown'})`);
  }

  return { text, model: params.model };
}

/**
 * Generates an AI completion using the hybrid strategy:
 *   OpenRouter Free (Key 1 → Key 2 → ...) → Prepaid Gemini Fallback
 */
export async function generateHybridAi<TJson = unknown>(
  options: AiCompletionOptions
): Promise<AiCompletionResult<TJson>> {
  const startedAt = Date.now();
  const jsonMode = Boolean(options.jsonMode);
  const allowFreeTier = options.allowFreeTier !== false;
  const temperature = options.temperature ?? 0.3;
  const maxTokens = options.maxTokens ?? 1200;
  const openRouterTimeoutMs = options.openRouterTimeoutMs ?? 12_000;
  const geminiTimeoutMs = options.geminiTimeoutMs ?? 20_000;

  const openRouterKeys = allowFreeTier ? getOpenRouterKeys() : [];
  const modelBatches = getOpenRouterModelBatches();
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const geminiModels = getGeminiModels();

  if (openRouterKeys.length === 0 && !geminiKey) {
    throw new Error(
      'No AI API keys configured. Set OPENROUTER_API_KEYS and/or GEMINI_API_KEY in environment variables.'
    );
  }

  const errors: string[] = [];
  let attempts = 0;

  // ── Tier 1: OpenRouter Free Models with Multi-Key Rotation ─────────────────
  if (openRouterKeys.length > 0) {
    // Pass 1: try primary batch across every OpenRouter key; Pass 2: secondary batch across keys
    for (let batchIdx = 0; batchIdx < modelBatches.length; batchIdx++) {
      const models = modelBatches[batchIdx];
      for (let keyIdx = 0; keyIdx < openRouterKeys.length; keyIdx++) {
        attempts += 1;
        try {
          const result = await callOpenRouter({
            apiKey: openRouterKeys[keyIdx],
            models,
            systemPrompt: options.systemPrompt,
            userPrompt: options.userPrompt,
            jsonMode,
            temperature,
            maxTokens,
            timeoutMs: openRouterTimeoutMs,
          });

          if (jsonMode) {
            const parsed = extractJsonFromText<TJson>(result.text);
            if (!parsed) {
              throw new Error(`Model ${result.model} returned non-JSON output`);
            }
            return {
              text: result.text,
              json: parsed,
              provider: 'openrouter',
              model: result.model,
              keySlot: keyIdx + 1,
              fallbackUsed: batchIdx > 0 || keyIdx > 0,
              attempts,
              latencyMs: Date.now() - startedAt,
            };
          }

          return {
            text: result.text,
            provider: 'openrouter',
            model: result.model,
            keySlot: keyIdx + 1,
            fallbackUsed: batchIdx > 0 || keyIdx > 0,
            attempts,
            latencyMs: Date.now() - startedAt,
          };
        } catch (err: any) {
          const msg = `OpenRouter[key#${keyIdx + 1}, batch#${batchIdx + 1}]: ${err?.message || String(err)}`;
          console.warn(`[ai-client] ${msg}`);
          errors.push(msg);
        }
      }
    }
  }

  // ── Tier 2: Prepaid Gemini API Fallback ────────────────────────────────────
  if (geminiKey) {
    for (const model of geminiModels) {
      attempts += 1;
      try {
        const result = await callGemini({
          apiKey: geminiKey,
          model,
          systemPrompt: options.systemPrompt,
          userPrompt: options.userPrompt,
          jsonMode,
          temperature,
          maxTokens,
          timeoutMs: geminiTimeoutMs,
        });

        if (jsonMode) {
          const parsed = extractJsonFromText<TJson>(result.text);
          if (!parsed) {
            throw new Error(`Gemini ${model} returned non-JSON output`);
          }
          return {
            text: result.text,
            json: parsed,
            provider: 'gemini',
            model: result.model,
            fallbackUsed: openRouterKeys.length > 0,
            attempts,
            latencyMs: Date.now() - startedAt,
          };
        }

        return {
          text: result.text,
          provider: 'gemini',
          model: result.model,
          fallbackUsed: openRouterKeys.length > 0,
          attempts,
          latencyMs: Date.now() - startedAt,
        };
      } catch (err: any) {
        const msg = `Gemini[${model}]: ${err?.message || String(err)}`;
        console.warn(`[ai-client] ${msg}`);
        errors.push(msg);
      }
    }
  }

  throw new Error(`All AI providers failed (${attempts} attempts). ${errors.slice(-2).join(' | ')}`);
}
