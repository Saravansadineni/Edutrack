import { Capacitor, CapacitorHttp } from '@capacitor/core';

// Google Gemini API Universal Client Service for EduTrack
// Features: Native CapacitorHttp networking, Dynamic Model Discovery, automatic multi-model failover, HTTP 429 quota resilience

export const FALLBACK_GEMINI_MODELS = [
  'gemini-2.0-flash',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash-lite',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
];

// In-memory cache for discovered working models to ensure instant responses
let cachedWorkingModel: string | null = null;
let cachedDiscoveredModels: { key: string; models: string[] } | null = null;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface NativeFetchResponse {
  ok: boolean;
  status: number;
  statusText: string;
  json: () => Promise<any>;
  text: () => Promise<string>;
}

/**
 * Native HTTP wrapper using CapacitorHttp on Android native,
 * with standard fetch fallback for web browser / test environments.
 */
async function nativeFetch(url: string, init?: RequestInit): Promise<NativeFetchResponse> {
  if (Capacitor.isNativePlatform()) {
    try {
      const method = (init?.method || 'GET') as 'GET' | 'POST' | 'PATCH' | 'DELETE';
      const headers: Record<string, string> = {};
      if (init?.headers) {
        if (init.headers instanceof Headers) {
          init.headers.forEach((val, key) => { headers[key] = val; });
        } else if (Array.isArray(init.headers)) {
          init.headers.forEach(([key, val]) => { headers[key] = val; });
        } else {
          Object.assign(headers, init.headers);
        }
      }
      let data: any = undefined;
      if (init?.body) {
        try {
          data = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
        } catch {
          data = init.body;
        }
      }

      const res = await CapacitorHttp.request({
        url,
        method,
        headers,
        data,
      });

      return {
        ok: res.status >= 200 && res.status < 300,
        status: res.status,
        statusText: String(res.status),
        json: async () => res.data,
        text: async () => typeof res.data === 'string' ? res.data : JSON.stringify(res.data),
      };
    } catch {
      // Fallback if native call fails
    }
  }

  const response = await fetch(url, init);
  return {
    ok: response.ok,
    status: response.status,
    statusText: response.statusText,
    json: () => response.json(),
    text: () => response.text(),
  };
}

export interface GeminiTestResult {
  success: boolean;
  model?: string;
  message: string;
}

/**
 * Dynamically queries Google's ModelService.ListModels to retrieve the exact
 * models supported by the user's specific API key and project permissions.
 */
export async function discoverAvailableModels(cleanKey: string): Promise<{
  models: string[];
  authError?: string;
}> {
  if (cachedDiscoveredModels && cachedDiscoveredModels.key === cleanKey) {
    return { models: cachedDiscoveredModels.models };
  }

  for (const apiVersion of ['v1beta', 'v1']) {
    try {
      const url = `https://generativelanguage.googleapis.com/${apiVersion}/models?key=${cleanKey}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      const res = await nativeFetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.models) && data.models.length > 0) {
          const contentModels: string[] = data.models
            .filter((m: { supportedGenerationMethods?: string[] }) =>
              Array.isArray(m.supportedGenerationMethods)
                ? m.supportedGenerationMethods.includes('generateContent')
                : true
            )
            .map((m: { name?: string }) => (m.name || '').replace(/^models\//, ''))
            .filter(Boolean);

          if (contentModels.length > 0) {
            // Sort models by reliability, quota availability, and latency:
            // High priority: gemini-2.0-flash, gemini-2.5-flash, gemini-2.5-flash-lite
            const sorted = contentModels.sort((a, b) => {
              const score = (name: string) => {
                let s = 0;
                const lower = name.toLowerCase();
                if (lower.includes('flash')) s += 100;
                if (lower.includes('2.0-flash') && !lower.includes('lite')) s += 70; // Highly stable free quota
                if (lower.includes('2.5-flash-lite')) s += 65;
                if (lower.includes('2.5-flash')) s += 60;
                if (lower.includes('2.0-flash-lite')) s += 55;
                if (lower.includes('3.5-flash-lite') || lower.includes('3.8')) s += 50;
                if (lower.includes('lite')) s += 10;
                if (lower.includes('pro')) s += 5;
                if (lower.includes('1.5-flash')) s -= 50; // deprioritize deprecated 1.5 flash
                return -s;
              };
              return score(a) - score(b);
            });

            cachedDiscoveredModels = { key: cleanKey, models: sorted };
            return { models: sorted };
          }
        }
      } else {
        const errJson = await res.json().catch(() => ({}));
        const msg = errJson?.error?.message || '';
        if (
          res.status === 400 &&
          (msg.includes('API_KEY_INVALID') || msg.includes('API key not valid'))
        ) {
          return {
            models: [],
            authError: 'The provided API key is invalid. Please check your key in Google AI Studio.',
          };
        }
        if (res.status === 403) {
          return {
            models: [],
            authError: 'API key lacks permissions or has expired. Please check your Google AI Studio project.',
          };
        }
      }
    } catch {
      // Continue to next API version or fallback
    }
  }

  return { models: [] };
}

/**
 * Validate a user's Google Gemini API key by testing live model connectivity.
 * Includes intelligent multi-model failover on HTTP 429 quota exhaustion.
 */
export async function testGeminiApiKey(apiKey: string): Promise<GeminiTestResult> {
  const cleanKey = apiKey ? apiKey.trim() : '';
  if (!cleanKey) {
    return {
      success: false,
      message: 'API Key is empty. Please paste your Google Gemini API key.',
    };
  }

  // 1. Dynamic Discovery via ModelService.ListModels
  const { models: discovered, authError } = await discoverAvailableModels(cleanKey);
  if (authError) {
    return {
      success: false,
      message: authError,
    };
  }

  // Combine discovered models with robust fallback candidate list
  const candidateModels = Array.from(new Set([...discovered, ...FALLBACK_GEMINI_MODELS]));

  let lastError = 'Unable to reach Google Gemini API';
  let saw429Error = false;

  // 2. Test generation probe across candidate models with automatic failover
  for (const model of candidateModels) {
    for (const apiVersion of ['v1beta', 'v1']) {
      try {
        const url = `https://generativelanguage.googleapis.com/${apiVersion}/models/${model}:generateContent?key=${cleanKey}`;
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 12000);

        const response = await nativeFetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [{ text: 'Respond with the word OK.' }],
              },
            ],
            generationConfig: {
              maxOutputTokens: 10,
              temperature: 0.1,
            },
          }),
        });

        clearTimeout(timeoutId);

        if (response.ok) {
          cachedWorkingModel = model;
          return {
            success: true,
            model,
            message: `Connected successfully! (Active Model: ${model})`,
          };
        }

        const errJson = await response.json().catch(() => ({}));
        const errMsg = errJson?.error?.message || `HTTP ${response.status} ${response.statusText}`;

        // Immediate exit on invalid key
        if (
          response.status === 400 &&
          (errMsg.includes('API_KEY_INVALID') || errMsg.includes('API key not valid'))
        ) {
          return {
            success: false,
            message: 'The provided API key is invalid. Please generate a new key at aistudio.google.com.',
          };
        }

        // On 429 Quota/Rate Limit: Do NOT abort! Failover to the next candidate model!
        if (response.status === 429) {
          saw429Error = true;
          lastError = `Model ${model} has exhausted its free request quota (HTTP 429).`;
          // Wait briefly before probing next model to avoid burst limits
          await sleep(500);
          continue;
        }

        lastError = errMsg;
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }
    }
  }

  if (saw429Error) {
    return {
      success: false,
      message: 'API Key is valid, but Google has rate-limited or exhausted daily quota (HTTP 429) across all models. Please wait 1 minute, create a fresh free key in a new project at aistudio.google.com, or check your account quota.',
    };
  }

  return {
    success: false,
    message: `API Key test failed: ${lastError}`,
  };
}

/**
 * Minimal test request proving API connectivity with the exact expected response shape.
 */
export async function testAiConnection(apiKey: string): Promise<{
  success: boolean;
  model: string;
  response: string;
  latencyMs: number;
  error?: string;
}> {
  const startTime = Date.now();
  try {
    const text = await generateWithGemini(apiKey, {
      prompt: 'Respond with exactly: {"status": "connected", "service": "EduTrack AI"}',
      responseMimeType: 'application/json',
      temperature: 0.1,
      maxOutputTokens: 60,
      timeoutMs: 15000,
    });
    const latencyMs = Date.now() - startTime;
    return {
      success: true,
      model: cachedWorkingModel || 'gemini-2.0-flash',
      response: text.trim(),
      latencyMs,
    };
  } catch (err: unknown) {
    const latencyMs = Date.now() - startTime;
    const msg = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      model: cachedWorkingModel || 'unknown',
      response: '',
      latencyMs,
      error: msg,
    };
  }
}

/**
 * Robust multimodal Gemini generation with dynamic model failover & HTTP 429 backoff retry
 */
export async function generateWithGemini(
  apiKey: string,
  requestPayload: {
    prompt: string;
    systemInstruction?: string;
    inlineData?: { mimeType: string; data: string }[];
    conversationHistory?: { role: string; parts: { text: string }[] }[];
    responseMimeType?: string;
    temperature?: number;
    maxOutputTokens?: number;
    timeoutMs?: number;
  }
): Promise<string> {
  const envKey =
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_GEMINI_API_KEY) ||
    (typeof window !== 'undefined' && (window as any).__GEMINI_API_KEY__) ||
    '';
  const cleanKey = (apiKey || envKey || '').trim();
  if (!cleanKey) {
    throw new Error('Google Gemini API key is missing. Please connect your free API key in Settings.');
  }

  const {
    prompt,
    systemInstruction,
    inlineData,
    conversationHistory = [],
    responseMimeType,
    temperature = 0.2,
    maxOutputTokens,
    timeoutMs = 45000,
  } = requestPayload;

  // Build current message parts
  const currentParts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];

  if (inlineData && inlineData.length > 0) {
    inlineData.forEach((item) => {
      currentParts.push({
        inlineData: {
          mimeType: item.mimeType,
          data: item.data,
        },
      });
    });
  }

  currentParts.push({ text: prompt });

  const contents = [
    ...conversationHistory,
    {
      role: 'user',
      parts: currentParts,
    },
  ];

  const bodyPayload: Record<string, unknown> = {
    contents,
    generationConfig: {
      temperature,
      ...(responseMimeType ? { responseMimeType } : {}),
      ...(maxOutputTokens ? { maxOutputTokens } : {}),
    },
  };

  if (systemInstruction) {
    bodyPayload.systemInstruction = {
      parts: [{ text: systemInstruction }],
    };
  }

  // Determine candidate models
  let candidateModels = FALLBACK_GEMINI_MODELS;
  const { models: discovered, authError } = await discoverAvailableModels(cleanKey);
  if (authError) {
    throw new Error(authError);
  }
  if (discovered.length > 0) {
    candidateModels = Array.from(new Set([...discovered, ...FALLBACK_GEMINI_MODELS]));
  }

  // If a known working model was previously cached, test it first
  if (cachedWorkingModel && candidateModels.includes(cachedWorkingModel)) {
    candidateModels = [
      cachedWorkingModel,
      ...candidateModels.filter((m) => m !== cachedWorkingModel),
    ];
  }

  let lastError: Error | null = null;
  let saw429Error = false;

  for (const model of candidateModels) {
    for (const apiVersion of ['v1beta', 'v1']) {
      // Allow up to 2 attempts per model (with exponential backoff on transient 429)
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const url = `https://generativelanguage.googleapis.com/${apiVersion}/models/${model}:generateContent?key=${cleanKey}`;
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

          let response: NativeFetchResponse;
          try {
            response = await nativeFetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify(bodyPayload),
            });
          } finally {
            clearTimeout(timeoutId);
          }

          if (!response.ok) {
            const errorJson = await response.json().catch(() => ({}));
            const msg = errorJson?.error?.message || `HTTP ${response.status} (${response.statusText})`;

            if (
              response.status === 400 &&
              (msg.includes('API_KEY_INVALID') || msg.includes('API key not valid'))
            ) {
              throw new Error('Your Google Gemini API key is invalid. Please verify it in Settings.');
            }

            // If 400 is due to unsupported responseMimeType in generationConfig on older models, remove and retry
            const genConfig = bodyPayload.generationConfig as Record<string, unknown> | undefined;
            if (response.status === 400 && genConfig && genConfig.responseMimeType) {
              delete genConfig.responseMimeType;
              continue;
            }

            // On 429: wait with backoff, then failover to the next model if repeated
            if (response.status === 429) {
              saw429Error = true;
              if (attempt === 0) {
                // Short wait before retry on same model
                await sleep(1000 + Math.random() * 500);
                continue;
              } else {
                // Failover to next candidate model
                lastError = new Error(`[${model}] Quota reached (HTTP 429)`);
                break;
              }
            }

            lastError = new Error(`[${model}] ${msg}`);
            break; // Try next endpoint / model
          }

          const result = await response.json().catch(() => ({}));
          const candidate = result?.candidates?.[0];
          const text = candidate?.content?.parts?.[0]?.text;
          if (!text) {
            if (candidate?.finishReason && candidate.finishReason !== 'STOP') {
              lastError = new Error(`[${model}] Response finished without text (${candidate.finishReason}).`);
            } else if (result?.promptFeedback?.blockReason) {
              lastError = new Error(`[${model}] Request was blocked by safety filters (${result.promptFeedback.blockReason}).`);
            } else {
              lastError = new Error(`[${model}] Model returned an empty response.`);
            }
            break;
          }

          // Cache successful working model for subsequent calls
          cachedWorkingModel = model;
          return text;
        } catch (err) {
          if (
            err instanceof Error &&
            err.message.includes('API key is invalid')
          ) {
            throw err;
          }
          lastError = err instanceof Error ? err : new Error(String(err));
          break;
        }
      }
    }
  }

  if (saw429Error) {
    throw new Error('Gemini API rate limit or quota exceeded (HTTP 429) across all models. Please wait 30–60 seconds, or create a fresh free key in a new Google AI Studio project.');
  }

  throw lastError || new Error('Failed to communicate with Google Gemini API across all models.');
}
