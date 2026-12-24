/* DEV DIARY
 * [24/12/2026 16:28] Universal schema for ai-wrapped. Keeping every type pure JSON-serializable
 * so packages/web can import it without dragging node:fs or sqlite into the browser bundle.
 * [24/12/2026 16:59] v2: added planning/mcp tool categories, subagent/adhoc flags, and 5 new wrap datasets.
 */

export type AgentSource =
  | 'antigravity'
  | 'claude-code'
  | 'codex'
  | 'gemini-cli'
  | 'opencode'
  | (string & {});

export type ToolCategory =
  | 'shell'
  | 'file_read'
  | 'file_edit'
  | 'search'
  | 'planning'
  | 'mcp'
  | 'web'
  | 'agent'
  | 'other';

export interface TokenUsage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  reasoning?: number;
  estimated?: boolean;
}

export interface NormalizedToolCall {
  name: string;
  category: ToolCategory;
  filePath?: string;
}

export interface NormalizedTurn {
  id: string;
  timestamp: string; // ISO-8601
  role: 'user' | 'assistant';
  text: string;
  model?: string;
  tokens?: TokenUsage;
  toolCalls: NormalizedToolCall[];
  codeLanguages: string[];
}

export interface NormalizedSession {
  id: string;
  source: AgentSource;
  projectName: string;
  projectPathHash: string;
  isAdhocProject?: boolean;
  isSubagent?: boolean;
  startedAt: string;
  endedAt: string;
  models: string[];
  turns: NormalizedTurn[];
}

export interface DiscoverOptions {
  homeDir?: string;
  customPaths?: string[];
}

export interface AdapterWarning {
  adapter: AgentSource;
  file?: string;
  message: string;
}

export interface AdapterParseResult {
  sessions: NormalizedSession[];
  filesScanned: number;
  warnings: AdapterWarning[];
}

export interface Adapter {
  id: AgentSource;
  displayName: string;
  discover(options?: DiscoverOptions): Promise<string[]>;
  parse(files: string[]): Promise<AdapterParseResult>;
}

export interface AdapterSummary {
  id: AgentSource;
  displayName: string;
  filesScanned: number;
  sessionsFound: number;
  warnings: number;
}

// --- Analytics & Wrapped Report Types ---

export interface ProjectStat {
  name: string;
  codename: string;
  pathHash: string;
  sessions: number;
  prompts: number;
  totalTokens: number;
  estimatedCostUsd: number;
  dominantSource: AgentSource;
  topLanguage: string;
  sharePercent: number;
}

export interface LanguageStat {
  language: string;
  count: number;
  sharePercent: number;
  color: string;
}

export interface ModelStat {
  model: string;
  displayName: string;
  source: AgentSource;
  turns: number;
  totalTokens: number;
  estimatedCostUsd: number;
  sharePercent: number;
}

export interface MonthlyEraPoint {
  month: string; // YYYY-MM
  label: string; // Jan '26
  totalTokens: number;
  sessions: number;
  bySource: Record<string, number>;
  dominantSource: AgentSource;
  dominantModel: string;
}

export interface ToolPersonalityStat {
  category: ToolCategory;
  label: string;
  count: number;
  sharePercent: number;
}

export interface DailyActivityPoint {
  date: string; // YYYY-MM-DD
  sessions: number;
  prompts: number;
  tokens: number;
}

export interface WeekdayStat {
  day: string;
  short: string;
  prompts: number;
  sharePercent: number;
}

export interface FunEquivalencies {
  typingHoursSaved: number;
  icedCoffees: number;
  lotrTrilogies: number;
  floppyDisks: number;
}

export interface SessionDepthStats {
  quickSnipes: number; // <= 3 user prompts or < 5m
  flowSessions: number; // 4..12 user prompts
  deepMarathons: number; // 13+ user prompts or >= 45m
  avgPromptsPerSession: number;
  focusTitle: string;
  focusSubtitle: string;
}

export interface LanguageMixEntry {
  code: string;
  name: string;
  percent: number;
}

export interface LanguageMixStats {
  englishPercent: number;
  indonesianPercent: number;
  languages: LanguageMixEntry[];
  label: string;
}

export interface ToneAnalysis {
  politenessScore: number; // 0..100
  politenessLabel: string;
  pleaseCount: number;
  thanksCount: number;
  sorryCount: number;
  urgencySpikes: number;
  questionRatio: number; // 0..1
  avgPromptWords: number;
  medianPromptWords: number;
  promptingStyle: string;
  promptingStyleDescription: string;
  topKeywords: Array<{ word: string; count: number }>;
  topCatchphrases: Array<{ phrase: string; count: number }>;
  topSlashCommands: Array<{ command: string; count: number }>;
  languageMix: LanguageMixStats;
}

export interface DebugSpiralHighlight {
  sessionId: string;
  projectName: string;
  projectCodename: string;
  source: AgentSource;
  startedAt: string;
  durationMinutes: number;
  turns: number;
  userPrompts: number;
  totalTokens: number;
  isLateNight: boolean;
}

export interface PromptHallEntry {
  text: string; // already secret-redacted
  wordCount: number;
  charCount: number;
  timestamp: string;
  projectName: string;
  projectCodename: string;
  source: AgentSource;
}

export interface ArchetypeResult {
  title: string;
  tagline: string;
  superpower: string;
  toxicTrait: string;
  toneSummary: string;
  roastLines: string[];
  prediction: string;
  enhancedByAi: boolean;
  providerLabel?: string;
}

export interface WrappedPeriodReport {
  id: string; // 'all-time' | '2026' | 'last-30d' | 'custom'
  label: string; // '2026 Wrapped' | 'Last 30 Days' | 'All Time'
  fromDate: string;
  toDate: string;

  // Slide 1: Intro / Totals
  totalSessions: number; // all sessions (human + subagents)
  humanSessions: number; // sessions started by user
  subagentRuns: number; // zero-prompt delegated subagent/swarm sessions
  totalPrompts: number;
  totalTurns: number;
  activeDays: number;
  distinctProjects: number;
  distinctModels: number;
  activeSources: AgentSource[];

  // Slide 2: Tokens, API Value & Fun Equivalencies
  tokens: {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
    reasoning: number;
    total: number;
    estimatedRatio: number;
  };
  estimatedApiValueUsd: number;
  novelEquivalents: number;
  equivalencies: FunEquivalencies;

  // Slide 3: Cache & Cost Wizard
  cacheHitRatePercent: number;
  estimatedCacheSavingsUsd: number;
  cacheBadgeTitle: string;
  cacheBadgeSubtitle: string;

  // Slide 4: Year in Pixels Heatmap Calendar
  dailyActivity: DailyActivityPoint[];
  busiestDay: DailyActivityPoint | null;

  // Slide 5: Top Projects
  topProjects: ProjectStat[];

  // Slide 6: Top Languages
  topLanguages: LanguageStat[];

  // Slide 7: Agent & Model Era Timeline
  monthlyEra: MonthlyEraPoint[];
  topModels: ModelStat[];
  sourceShare: Array<{
    source: AgentSource;
    displayName: string;
    sessions: number;
    tokens: number;
    sharePercent: number;
  }>;
  mostLoyalModel: ModelStat | null;
  eraHeadline: string;

  // Slide 8: Tool-Use Personality
  totalToolCalls: number;
  toolBreakdown: ToolPersonalityStat[];
  toolPersonalityTitle: string;
  toolPersonalitySubtitle: string;

  // Slide 9: Coding Rhythm (Peak Hours + Weekday Warrior)
  hourlyDistribution: number[]; // length 24 (local hour 0..23)
  weekdayDistribution: number[]; // length 7 (Sun=0..Sat=6)
  weekdayBreakdown: WeekdayStat[];
  weekendPercent: number;
  weekdayBadge: string;
  peakHour: number;
  peakHourLabel: string;
  peakWeekday: string;
  longestStreakDays: number;
  lateNightPercent: number; // 00:00..04:59
  chronotypeBadge: string;
  chronotypeSubtitle: string;

  // Slide 10: Session Depth & Focus Spectrum
  sessionDepth: SessionDepthStats;

  // Slide 11 & 12: Tone, Politeness, Catchphrases, Slash Commands & Language Mix
  tone: ToneAnalysis;

  // Slide 13: Longest Debugging Spiral (human sessions only!)
  longestSpiral: DebugSpiralHighlight | null;

  // Slide 14: Prompt Hall of Fame
  promptHallOfFame: {
    shortestLazy: PromptHallEntry | null;
    longestSpec: PromptHallEntry | null;
  };

  // Slide 15: Developer Archetype & Roast
  archetype: ArchetypeResult;
}

export interface WrappedReport {
  schemaVersion: '1.1.0';
  generatedAt: string;
  isDemo: boolean;
  defaultAnonymized: boolean;
  defaultPeriodId: string;
  adapters: AdapterSummary[];
  warnings: AdapterWarning[];
  periods: Record<string, WrappedPeriodReport>;
  periodOrder: string[];
}

export interface PromptDigest {
  periodLabel: string;
  statsSummary: {
    totalSessions: number;
    humanSessions: number;
    subagentRuns: number;
    totalPrompts: number;
    totalTokens: number;
    estimatedApiValueUsd: number;
    cacheHitRatePercent: number;
    activeDays: number;
    distinctProjects: number;
    topLanguages: string[];
    topAgents: string[];
    mostLoyalModel: string;
    peakHourLabel: string;
    longestStreakDays: number;
    politenessScore: number;
    pleaseCount: number;
    thanksCount: number;
    urgencySpikes: number;
    promptingStyle: string;
    toolPersonality: string;
  };
  samplePrompts: string[];
  byteSize: number;
}
