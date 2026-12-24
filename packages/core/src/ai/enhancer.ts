import type {
  ArchetypeResult,
  NormalizedSession,
  PromptDigest,
  WrappedPeriodReport,
} from '../schema.js';
import { getAgentDisplayName } from '../adapters/utils.js';
import { redactText } from '../privacy/redactor.js';

export type AiProviderKind = 'ollama' | 'gemini' | 'anthropic' | 'openai';

export interface DetectedAiProvider {
  kind: AiProviderKind;
  label: string;
  model: string;
  endpoint: string;
  isLocal: boolean;
}

/**
 * Builds a compact, strictly secret-redacted digest (~2-4 KB) of user prompts + aggregate stats.
 * Never includes source code files, tool outputs, or raw project paths.
 */
export function buildRedactedPromptDigest(
  period: WrappedPeriodReport,
  sessions: NormalizedSession[],
  maxSamples = 24,
): PromptDigest {
  const fromMs = Date.parse(period.fromDate);
  const toMs = Date.parse(period.toDate);

  const allUserPrompts: string[] = [];
  for (const s of sessions) {
    const sMs = Date.parse(s.startedAt);
    if (Number.isFinite(fromMs) && sMs < fromMs) continue;
    if (Number.isFinite(toMs) && sMs > toMs) continue;

    for (const t of s.turns) {
      if (t.role !== 'user') continue;
      const scrubbed = redactText(t.text).replace(/\s+/g, ' ').trim();
      if (scrubbed.length < 4) continue;
      allUserPrompts.push(scrubbed.length > 160 ? `${scrubbed.slice(0, 157)}...` : scrubbed);
    }
  }

  // Stratified sample evenly across the time window
  const samplePrompts: string[] = [];
  if (allUserPrompts.length <= maxSamples) {
    samplePrompts.push(...allUserPrompts);
  } else {
    const step = allUserPrompts.length / maxSamples;
    for (let i = 0; i < maxSamples; i++) {
      const picked = allUserPrompts[Math.floor(i * step)];
      if (picked) samplePrompts.push(picked);
    }
  }

  const basePayload = {
    periodLabel: period.label,
    statsSummary: {
      totalSessions: period.totalSessions,
      humanSessions: period.humanSessions,
      subagentRuns: period.subagentRuns,
      totalPrompts: period.totalPrompts,
      totalTokens: period.tokens.total,
      estimatedApiValueUsd: period.estimatedApiValueUsd,
      cacheHitRatePercent: period.cacheHitRatePercent,
      activeDays: period.activeDays,
      distinctProjects: period.distinctProjects,
      topLanguages: period.topLanguages.slice(0, 4).map((l) => l.language),
      topAgents: period.sourceShare.slice(0, 4).map((s) => getAgentDisplayName(s.source)),
      mostLoyalModel: period.mostLoyalModel?.displayName ?? 'AI',
      peakHourLabel: period.peakHourLabel,
      longestStreakDays: period.longestStreakDays,
      politenessScore: period.tone.politenessScore,
      pleaseCount: period.tone.pleaseCount,
      thanksCount: period.tone.thanksCount,
      urgencySpikes: period.tone.urgencySpikes,
      promptingStyle: period.tone.promptingStyle,
      toolPersonality: period.toolPersonalityTitle,
    },
    samplePrompts,
  };

  const byteSize = Buffer.byteLength(JSON.stringify(basePayload), 'utf8');
  return { ...basePayload, byteSize };
}

export async function detectAvailableAiProviders(): Promise<DetectedAiProvider[]> {
  const providers: DetectedAiProvider[] = [];

  // 1. Check local Ollama (fast 800ms timeout)
  const ollamaBase = process.env.OLLAMA_HOST || 'http://127.0.0.1:11434';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 800);
    const res = await fetch(`${ollamaBase.replace(/\/$/, '')}/api/tags`, { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const json = (await res.json()) as { models?: Array<{ name: string }> };
      const firstModel = json.models?.[0]?.name;
      if (firstModel) {
        providers.push({
          kind: 'ollama',
          label: `Ollama Local (${firstModel}) — 100% on-device`,
          model: firstModel,
          endpoint: `${ollamaBase.replace(/\/$/, '')}/api/chat`,
          isLocal: true,
        });
      }
    }
  } catch {
    // Ollama not running locally
  }

  // 2. Check environment API keys
  if (process.env.GEMINI_API_KEY) {
    const model = process.env.AI_WRAPPED_GEMINI_MODEL || 'gemini-2.5-flash';
    providers.push({
      kind: 'gemini',
      label: `Google Gemini (${model} via GEMINI_API_KEY)`,
      model,
      endpoint: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      isLocal: false,
    });
  }

  if (process.env.ANTHROPIC_API_KEY) {
    const model = process.env.AI_WRAPPED_ANTHROPIC_MODEL || 'claude-3-5-haiku-latest';
    providers.push({
      kind: 'anthropic',
      label: `Anthropic (${model} via ANTHROPIC_API_KEY)`,
      model,
      endpoint: 'https://api.anthropic.com/v1/messages',
      isLocal: false,
    });
  }

  if (process.env.OPENAI_API_KEY) {
    const model = process.env.AI_WRAPPED_OPENAI_MODEL || 'gpt-4o-mini';
    providers.push({
      kind: 'openai',
      label: `OpenAI (${model} via OPENAI_API_KEY)`,
      model,
      endpoint: 'https://api.openai.com/v1/chat/completions',
      isLocal: false,
    });
  }

  return providers;
}

const SYSTEM_PROMPT = `You are writing the "Developer Archetype & Roast" slide for a Spotify-Wrapped-style AI coding replay.
Be playful, sharp, witty, warm, and genuinely observant based ONLY on the provided JSON digest.
Keep it PG-13 and developer-relatable.
Return ONLY valid JSON matching this exact schema (no markdown fences, no commentary):
{
  "title": "3-5 word iconic archetype title (e.g. 'The Polite 3 AM Architect')",
  "tagline": "One punchy subtitle sentence (max 95 chars)",
  "superpower": "One witty strength sentence (max 110 chars)",
  "toxicTrait": "One funny relatable habit (max 110 chars)",
  "toneSummary": "Short 5-8 word summary of how they talk to AI",
  "roastLines": ["3 short witty, specific roast bullets referencing their real stats/prompts"],
  "prediction": "One funny prediction for next year (max 110 chars)"
}`;

function parseAiArchetypeJson(rawText: string, providerLabel: string): ArchetypeResult | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1) return null;

  try {
    const obj = JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    if (typeof obj.title !== 'string' || typeof obj.tagline !== 'string') return null;
    const roastLines = Array.isArray(obj.roastLines)
      ? obj.roastLines.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 3)
      : [];

    return {
      title: obj.title.trim(),
      tagline: obj.tagline.trim(),
      superpower: typeof obj.superpower === 'string' ? obj.superpower.trim() : 'Shipping faster than coffee cools.',
      toxicTrait: typeof obj.toxicTrait === 'string' ? obj.toxicTrait.trim() : 'One more prompt before bed.',
      toneSummary: typeof obj.toneSummary === 'string' ? obj.toneSummary.trim() : 'Sharp & Iterative',
      roastLines: roastLines.length > 0 ? roastLines : ['Your token counter deserves hazard pay.'],
      prediction: typeof obj.prediction === 'string' ? obj.prediction.trim() : 'Next year: twice the code, half the boilerplate.',
      enhancedByAi: true,
      providerLabel,
    };
  } catch {
    return null;
  }
}

export async function enhanceArchetypeWithAi(
  digest: PromptDigest,
  provider: DetectedAiProvider,
  modelOverride?: string,
): Promise<ArchetypeResult | null> {
  const model = modelOverride || provider.model;
  const userMessage = JSON.stringify({
    stats: digest.statsSummary,
    sampleUserPrompts: digest.samplePrompts,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);

  try {
    let rawText = '';

    if (provider.kind === 'ollama') {
      const res = await fetch(provider.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          stream: false,
          format: 'json',
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userMessage },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Ollama returned ${res.status}`);
      const json = (await res.json()) as { message?: { content?: string } };
      rawText = json.message?.content ?? '';
    } else if (provider.kind === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY ?? '')}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: 'user', parts: [{ text: userMessage }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.9 },
        }),
      });
      if (!res.ok) throw new Error(`Gemini API returned ${res.status}`);
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    } else if (provider.kind === 'anthropic') {
      const res = await fetch(provider.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': process.env.ANTHROPIC_API_KEY ?? '',
          'anthropic-version': '2023-06-01',
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          max_tokens: 700,
          system: SYSTEM_PROMPT,
          messages: [{ role: 'user', content: userMessage }],
        }),
      });
      if (!res.ok) throw new Error(`Anthropic API returned ${res.status}`);
      const json = (await res.json()) as { content?: Array<{ text?: string }> };
      rawText = json.content?.[0]?.text ?? '';
    } else if (provider.kind === 'openai') {
      const res = await fetch(provider.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.OPENAI_API_KEY ?? ''}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userMessage },
          ],
        }),
      });
      if (!res.ok) throw new Error(`OpenAI API returned ${res.status}`);
      const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      rawText = json.choices?.[0]?.message?.content ?? '';
    }

    return parseAiArchetypeJson(rawText, `${provider.kind}/${model}`);
  } finally {
    clearTimeout(timer);
  }
}
