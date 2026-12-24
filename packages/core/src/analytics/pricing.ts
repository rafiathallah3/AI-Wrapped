import type { TokenUsage } from '../schema.js';

export interface ModelPricing {
  inputPerMillion: number;
  outputPerMillion: number;
  cacheReadPerMillion: number;
  cacheWritePerMillion: number;
}

/**
 * Curated public API reference rates (USD per 1M tokens) used to compute "Estimated API Value"
 * and "Cache Savings". Local Ollama/Llama models default to $0.
 */
const PRICING_RULES: Array<{ match: RegExp; pricing: ModelPricing }> = [
  {
    match: /(ollama|llama|qwen|mistral|phi-?\d|gemma|local)/i,
    pricing: { inputPerMillion: 0, outputPerMillion: 0, cacheReadPerMillion: 0, cacheWritePerMillion: 0 },
  },
  {
    match: /claude.*opus/i,
    pricing: { inputPerMillion: 15, outputPerMillion: 75, cacheReadPerMillion: 1.5, cacheWritePerMillion: 18.75 },
  },
  {
    match: /claude.*sonnet/i,
    pricing: { inputPerMillion: 3, outputPerMillion: 15, cacheReadPerMillion: 0.3, cacheWritePerMillion: 3.75 },
  },
  {
    match: /claude.*haiku/i,
    pricing: { inputPerMillion: 0.8, outputPerMillion: 4, cacheReadPerMillion: 0.08, cacheWritePerMillion: 1 },
  },
  {
    match: /gemini.*(pro|neon|carbon|hydrogen|ultra)/i,
    pricing: { inputPerMillion: 1.25, outputPerMillion: 10, cacheReadPerMillion: 0.125, cacheWritePerMillion: 1.25 },
  },
  {
    match: /gemini.*(flash|helium|lite)/i,
    pricing: { inputPerMillion: 0.3, outputPerMillion: 2.5, cacheReadPerMillion: 0.03, cacheWritePerMillion: 0.3 },
  },
  {
    match: /(gpt-?5|o3|codex)/i,
    pricing: { inputPerMillion: 2.5, outputPerMillion: 10, cacheReadPerMillion: 0.25, cacheWritePerMillion: 2.5 },
  },
  {
    match: /(mini|nano)/i,
    pricing: { inputPerMillion: 0.4, outputPerMillion: 1.6, cacheReadPerMillion: 0.1, cacheWritePerMillion: 0.4 },
  },
  {
    match: /(gpt-?4|o1)/i,
    pricing: { inputPerMillion: 2, outputPerMillion: 8, cacheReadPerMillion: 0.5, cacheWritePerMillion: 2 },
  },
  {
    match: /deepseek/i,
    pricing: { inputPerMillion: 0.55, outputPerMillion: 2.19, cacheReadPerMillion: 0.14, cacheWritePerMillion: 0.55 },
  },
];

const DEFAULT_PRICING: ModelPricing = {
  inputPerMillion: 2.0,
  outputPerMillion: 8.0,
  cacheReadPerMillion: 0.25,
  cacheWritePerMillion: 2.0,
};

export function getModelPricing(modelName?: string): ModelPricing {
  if (!modelName) return DEFAULT_PRICING;
  for (const rule of PRICING_RULES) {
    if (rule.match.test(modelName)) return rule.pricing;
  }
  return DEFAULT_PRICING;
}

export function estimateTurnCostUsd(tokens: TokenUsage | undefined, modelName?: string): {
  actualCostUsd: number;
  uncachedInputCostUsd: number;
  cacheSavingsUsd: number;
} {
  if (!tokens) return { actualCostUsd: 0, uncachedInputCostUsd: 0, cacheSavingsUsd: 0 };
  const p = getModelPricing(modelName);
  const M = 1_000_000;

  const inputCost = (tokens.input / M) * p.inputPerMillion;
  const outputCost = ((tokens.output + (tokens.reasoning ?? 0)) / M) * p.outputPerMillion;
  const cacheReadCost = (tokens.cacheRead / M) * p.cacheReadPerMillion;
  const cacheWriteCost = (tokens.cacheWrite / M) * p.cacheWritePerMillion;

  const actualCostUsd = inputCost + outputCost + cacheReadCost + cacheWriteCost;
  const uncachedEquivalentForCacheReads = (tokens.cacheRead / M) * p.inputPerMillion;
  const cacheSavingsUsd = Math.max(0, uncachedEquivalentForCacheReads - cacheReadCost);

  return {
    actualCostUsd,
    uncachedInputCostUsd: inputCost + uncachedEquivalentForCacheReads,
    cacheSavingsUsd,
  };
}

const EFFORT_LABELS: Record<string, string> = {
  xhigh: 'XHigh',
  high: 'High',
  medium: 'Medium',
  med: 'Medium',
  low: 'Low',
};

export function formatModelDisplayName(rawModel: string): string {
  const cleaned = rawModel
    .replace(/^(anthropic|openai|google|openrouter)\//i, '')
    .replace(/-\d{8}$/, '')
    .trim();

  // Antigravity Gemini 4 family: gemini-4-(neon|carbon|helium|hydrogen)-(?:tiered-)?(xhigh|high|medium|low)
  const g4Match = cleaned.match(/^gemini-4-(neon|carbon|helium|hydrogen)(?:-tiered)?-(xhigh|high|medium|low)$/i);
  if (g4Match) {
    const tier = g4Match[1]![0]!.toUpperCase() + g4Match[1]!.slice(1).toLowerCase();
    const effort = EFFORT_LABELS[g4Match[2]!.toLowerCase()] ?? g4Match[2]!;
    return `Gemini ${tier} (${effort})`;
  }

  const prettyMap: Record<string, string> = {
    'claude-sonnet-4-5': 'Claude Sonnet 4.5',
    'claude-opus-4-5': 'Claude Opus 4.5',
    'claude-3-7-sonnet': 'Claude 3.7 Sonnet',
    'claude-3-5-sonnet': 'Claude 3.5 Sonnet',
    'gpt-5-codex': 'GPT-5 Codex',
    'o4-mini': 'OpenAI o4-mini',
    'gemini-2.5-pro': 'Gemini 2.5 Pro',
    'gemini-2.5-flash': 'Gemini 2.5 Flash',
  };

  if (prettyMap[cleaned.toLowerCase()]) {
    return prettyMap[cleaned.toLowerCase()]!;
  }

  return cleaned
    .split(/[-_]/)
    .map((part) => {
      if (!part) return '';
      if (/^\d/.test(part)) return part;
      if (part.toLowerCase() === 'gpt') return 'GPT';
      if (part.toLowerCase() === 'xhigh') return 'XHigh';
      return part[0]!.toUpperCase() + part.slice(1);
    })
    .join(' ');
}
