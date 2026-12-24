import type { AgentSource, LanguageMixStats, PromptHallEntry, ToneAnalysis } from '../schema.js';
import { redactText } from '../privacy/redactor.js';

export interface UserPromptSample {
  text: string;
  timestamp: string;
  projectName: string;
  projectCodename: string;
  source: AgentSource;
}

// Bilingual English + Indonesian/Indoglish tone lexicons
const PLEASE_REGEX = /\b(please|pls|plz|kindly|could you|would you|can you|tolong|bantu|mohon|dong)\b/gi;
const THANKS_REGEX = /\b(thanks|thank you|thx|ty|appreciate it|awesome|great job|nice!|makasih|terima kasih|mantap|keren)\b/gi;
const SORRY_REGEX = /\b(sorry|my bad|apologies|oops|maaf|sori)\b/gi;
const FRUSTRATION_REGEX =
  /(\?{2,}|!{2,}|\b(still broken|doesn'?t work|not working|why is this|wtf|broken again|error again|failed again|gak jalan|masih error|kenapa masih|kok masih)\b)/gi;

const INDONESIAN_CUE_REGEX =
  /\b(tolong|bantu|makasih|terima kasih|mantap|keren|kenapa|gimana|bagaimana|bisa|tidak|gak|nggak|ga|yang|untuk|dengan|dong|sih|nih|kalau|kalo|udah|sudah|belum|masih|jangan|biar|pake|pakai|coba|cek|ubah|tambah|hapus|lanjut|bikin|buat)\b/gi;

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'have', 'your', 'about', 'into', 'just',
  'what', 'when', 'where', 'which', 'will', 'would', 'could', 'should', 'there', 'their', 'then',
  'than', 'them', 'they', 'been', 'were', 'also', 'make', 'like', 'some', 'more', 'need', 'want',
  'please', 'can', 'you', 'are', 'but', 'not', 'all', 'our', 'out', 'use', 'using', 'how', 'why',
  'here', 'only', 'very', 'really', 'still', 'after', 'before', 'does', 'dont', 'think', 'know',
  'yang', 'dan', 'untuk', 'dari', 'dengan', 'ini', 'itu', 'bisa', 'ada', 'nya', 'aja', 'kalau',
  'grill-me', 'plan', 'goal', 'compact', 'proceed', 'approved',
]);

const BORING_BIGRAMS = new Set([
  'in the', 'of the', 'to the', 'on the', 'for the', 'and the', 'is the', 'it is', 'to be',
  'you can', 'i want', 'i have', 'i need', 'we can', 'if you', 'on this', 'in this', 'of this',
  'is a', 'as a', 'for a', 'with a', 'that is', 'it to', 'to make', 'the user', 'the file',
]);

function countWords(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.length;
}

function isLikelyCapsBurst(text: string): boolean {
  const letters = text.replace(/[^A-Za-z]/g, '');
  if (letters.length < 8) return false;
  const upper = letters.replace(/[^A-Z]/g, '').length;
  return upper / letters.length >= 0.72;
}

/**
 * Extracts leading slash commands (e.g. "/plan", "/grill-me", "/goal", "/ new")
 * and returns the clean natural-language prompt body.
 */
function peelSlashCommands(text: string): { commands: string[]; body: string } {
  const commands: string[] = [];
  let rest = text.trim();

  // Match one or more leading slash commands like "/grill-me /plan ..." or "/ new"
  while (true) {
    const m = rest.match(/^\/\s*([a-z][a-z0-9_-]{1,24})(?:\s+|$)/i);
    if (!m) break;
    commands.push(`/${m[1]!.toLowerCase()}`);
    rest = rest.slice(m[0].length).trim();
  }

  return { commands, body: rest };
}

export function analyzeToneAndHallOfFame(prompts: UserPromptSample[]): {
  tone: ToneAnalysis;
  hallOfFame: {
    shortestLazy: PromptHallEntry | null;
    longestSpec: PromptHallEntry | null;
  };
} {
  if (prompts.length === 0) {
    return {
      tone: {
        politenessScore: 50,
        politenessLabel: 'Neutral Operator',
        pleaseCount: 0,
        thanksCount: 0,
        sorryCount: 0,
        urgencySpikes: 0,
        questionRatio: 0,
        avgPromptWords: 0,
        medianPromptWords: 0,
        promptingStyle: 'Balanced Collaborator',
        promptingStyleDescription: 'A steady mix of concise commands and detailed context.',
        topKeywords: [],
        topCatchphrases: [],
        topSlashCommands: [],
        languageMix: { englishPercent: 100, indonesianPercent: 0, label: 'English-First Builder' },
      },
      hallOfFame: { shortestLazy: null, longestSpec: null },
    };
  }

  let pleaseCount = 0;
  let thanksCount = 0;
  let sorryCount = 0;
  let politePromptCount = 0;
  let urgencySpikes = 0;
  let questionPrompts = 0;
  let debugPrompts = 0;
  let indonesianPrompts = 0;
  const wordCounts: number[] = [];
  const keywordCounts = new Map<string, number>();
  const slashCounts = new Map<string, number>();
  const phraseCounts = new Map<string, number>();

  let shortestCandidate: { entry: PromptHallEntry; score: number } | null = null;
  let longestCandidate: PromptHallEntry | null = null;

  for (const p of prompts) {
    const cleanRaw = redactText(p.text).trim();
    if (!cleanRaw) continue;

    // Skip system approval clicks like "[Approved] implementation_plan.md"
    if (/^\[Approved\]/i.test(cleanRaw)) continue;

    const { commands, body } = peelSlashCommands(cleanRaw);
    for (const cmd of commands) {
      slashCounts.set(cmd, (slashCounts.get(cmd) ?? 0) + 1);
    }

    const clean = body || '';
    if (!clean) continue;

    const wc = countWords(clean);
    wordCounts.push(wc);

    const pMatches = clean.match(PLEASE_REGEX)?.length ?? 0;
    const tMatches = clean.match(THANKS_REGEX)?.length ?? 0;
    const sMatches = clean.match(SORRY_REGEX)?.length ?? 0;
    pleaseCount += pMatches;
    thanksCount += tMatches;
    sorryCount += sMatches;
    if (pMatches + tMatches + sMatches > 0) politePromptCount += 1;

    const frustMatches = clean.match(FRUSTRATION_REGEX)?.length ?? 0;
    if (frustMatches > 0 || isLikelyCapsBurst(clean)) {
      urgencySpikes += 1;
    }

    if (clean.includes('?')) questionPrompts += 1;
    if (/\b(error|exception|traceback|stack|bug|fix|broken|fail|crash|debug)\b/i.test(clean)) {
      debugPrompts += 1;
    }

    // Bilingual cue check (requires >=2 Indonesian cues or explicit unmistakable cue)
    const idHits = clean.match(INDONESIAN_CUE_REGEX)?.length ?? 0;
    if (idHits >= 2 || /\b(tolong|makasih|terima kasih|mantap|kenapa|gimana|gak jalan|masih error)\b/i.test(clean)) {
      indonesianPrompts += 1;
    }

    // Keywords (stripped of slash commands & redacted placeholders)
    const tokens = clean.toLowerCase().match(/[a-z][a-z0-9_-]{3,20}/g) ?? [];
    for (const tok of tokens) {
      if (STOP_WORDS.has(tok) || tok.startsWith('redacted')) continue;
      keywordCounts.set(tok, (keywordCounts.get(tok) ?? 0) + 1);
    }

    // Catchphrase 2-word n-grams (captures iconic habits like "hey bro", "looks good", "could you")
    const phraseWords = clean
      .toLowerCase()
      .replace(/[^a-z0-9'\s-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !w.startsWith('redacted'));
    const seenInThisPrompt = new Set<string>();
    for (let i = 0; i < phraseWords.length - 1; i++) {
      const a = phraseWords[i]!;
      const b = phraseWords[i + 1]!;
      const bg = `${a} ${b}`;
      if (BORING_BIGRAMS.has(bg) || seenInThisPrompt.has(bg)) continue;
      if (a.length <= 2 && b.length <= 2) continue;
      seenInThisPrompt.add(bg);
      phraseCounts.set(bg, (phraseCounts.get(bg) ?? 0) + 1);
    }

    // Hall of Fame candidates (skip 1-char confirmations like "y", "k" or pure slash commands)
    const isRealText =
      /[A-Za-z]{2,}/.test(clean) &&
      !/^(y|n|ok|yes|no|continue|proceed|approve|approved)$/i.test(clean);

    if (isRealText) {
      const entry: PromptHallEntry = {
        text: clean.length > 280 ? `${clean.slice(0, 277)}...` : clean,
        wordCount: wc,
        charCount: clean.length,
        timestamp: p.timestamp,
        projectName: p.projectName,
        projectCodename: p.projectCodename,
        source: p.source,
      };

      if (clean.length >= 3) {
        const score = clean.length + wc * 2;
        if (!shortestCandidate || score < shortestCandidate.score) {
          shortestCandidate = { entry, score };
        }
      }

      if (!longestCandidate || wc > longestCandidate.wordCount) {
        longestCandidate = entry;
      }
    }
  }

  const n = Math.max(1, wordCounts.length);
  const sortedWc = [...wordCounts].sort((a, b) => a - b);
  const avgPromptWords = Math.round(wordCounts.reduce((a, b) => a + b, 0) / n);
  const medianPromptWords = sortedWc[Math.floor(sortedWc.length / 2)] ?? 0;
  const questionRatio = Math.round((questionPrompts / n) * 100) / 100;

  const politeRatio = politePromptCount / n;
  const frustrationRatio = urgencySpikes / n;
  const rawPoliteness = Math.round(45 + politeRatio * 68 - frustrationRatio * 30);
  const politenessScore = Math.max(5, Math.min(99, rawPoliteness));

  let politenessLabel = 'Pragmatic Commander';
  if (politenessScore >= 82) politenessLabel = 'Polite Overlord (AI Will Spare You)';
  else if (politenessScore >= 65) politenessLabel = 'Courteous Collaborator';
  else if (politenessScore >= 45) politenessLabel = 'Crisp & Direct Operator';
  else if (politenessScore >= 28) politenessLabel = 'No-Nonsense Taskmaster';
  else politenessLabel = 'Pure Chaos & Caps-Lock';

  let promptingStyle = 'Balanced Collaborator';
  let promptingStyleDescription = 'Clean mix of context, questions, and iterative steering.';
  if (avgPromptWords >= 55) {
    promptingStyle = 'Spec Architect';
    promptingStyleDescription = 'You write mini PRDs before letting the model touch a single line.';
  } else if (debugPrompts / n >= 0.42) {
    promptingStyle = 'Surgical Debugger';
    promptingStyleDescription = 'Stack traces first, pleasantries second. You hunt root causes fast.';
  } else if (avgPromptWords <= 16) {
    promptingStyle = 'Vibe Commander';
    promptingStyleDescription = 'Short, punchy directives. Why use 50 words when "make it pop" works?';
  } else if (questionRatio >= 0.45) {
    promptingStyle = 'Socratic Pair-Programmer';
    promptingStyleDescription = 'You treat AI like a staff engineer to rubber-duck trade-offs with.';
  }

  const topKeywords = [...keywordCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([word, count]) => ({ word, count }));

  const topCatchphrases = [...phraseCounts.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([phrase, count]) => ({ phrase, count }));

  const topSlashCommands = [...slashCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([command, count]) => ({ command, count }));

  const indonesianPercent = Math.round((indonesianPrompts / n) * 1000) / 10;
  const englishPercent = Math.max(0, Math.round((100 - indonesianPercent) * 10) / 10);
  let langLabel = 'English-First Builder';
  if (indonesianPercent >= 60) langLabel = 'Bahasa Indonesia Native';
  else if (indonesianPercent >= 12) langLabel = 'Bilingual Indoglish Switcher';
  else if (indonesianPercent >= 3) langLabel = 'English + Occasional Indoglish';

  const languageMix: LanguageMixStats = {
    englishPercent,
    indonesianPercent,
    label: langLabel,
  };

  return {
    tone: {
      politenessScore,
      politenessLabel,
      pleaseCount,
      thanksCount,
      sorryCount,
      urgencySpikes,
      questionRatio,
      avgPromptWords,
      medianPromptWords,
      promptingStyle,
      promptingStyleDescription,
      topKeywords,
      topCatchphrases,
      topSlashCommands,
      languageMix,
    },
    hallOfFame: {
      shortestLazy: shortestCandidate?.entry ?? null,
      longestSpec: longestCandidate,
    },
  };
}
