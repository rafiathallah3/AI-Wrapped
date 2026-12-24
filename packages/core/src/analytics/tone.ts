import type {
  AgentSource,
  LanguageMixEntry,
  LanguageMixStats,
  PromptHallEntry,
  ToneAnalysis,
} from '../schema.js';
import { redactText } from '../privacy/redactor.js';

export interface UserPromptSample {
  text: string;
  timestamp: string;
  projectName: string;
  projectCodename: string;
  source: AgentSource;
}

// Multilingual tone & politeness lexicons (English, Indonesian, Spanish, French, German, Portuguese, Italian, Dutch, Turkish, Vietnamese, CJK, Korean, Russian)
const PLEASE_REGEX =
  /(\b(please|pls|plz|kindly|could you|would you|can you|tolong|bantu|mohon|dong|por favor|podr[ií]as|s'il vous pla[iî]t|s'il te pla[iî]t|svp|pourrais-tu|bitte|k[oö]nntest du|poderia|per favore|potresti|alsjeblieft|alstublieft|l[uü]tfen|l[aà]m [oơ]n)\b|お願いします|お願い|ください|부탁|주세요|麻烦|帮忙|请|пожалуйста)/gi;
const THANKS_REGEX =
  /(\b(thanks|thank you|thx|ty|appreciate it|awesome|great job|nice!|makasih|terima kasih|mantap|keren|gracias|muchas gracias|genial|merci|parfait|danke|vielen dank|obrigado|obrigada|valeu|grazie|bedankt|dank je|dzi[eę]ki|dzi[eę]kuj[eę]|te[sş]ekk[uü]r|c[aả]m [oơ]n)\b|ありがとう|助かり|감사|고마워|谢谢|感谢|спасибо)/gi;
const SORRY_REGEX =
  /(\b(sorry|my bad|apologies|oops|maaf|sori|perd[oó]n|lo siento|disculpa|d[eé]sol[eé]|pardon|entschuldigung|tut mir leid|desculpa|desculpe|scusa)\b|すみません|ごめん|죄송|미안|抱歉|不好意思|извини|прости)/gi;
const FRUSTRATION_REGEX =
  /(\?{2,}|!{2,}|\b(still broken|doesn'?t work|not working|why is this|wtf|broken again|error again|failed again|gak jalan|masih error|kenapa masih|kok masih|no funciona|sigue fallando|ne marche pas|funktioniert nicht|n[aã]o funciona)\b|動かない|안 돼|还是报错|не работает)/gi;

interface LatinLangRule {
  code: string;
  name: string;
  cues: RegExp;
  strong: RegExp;
}

const LATIN_LANG_RULES: LatinLangRule[] = [
  {
    code: 'id',
    name: 'Indonesian',
    cues: /\b(tolong|bantu|makasih|terima kasih|mantap|keren|kenapa|gimana|bagaimana|bisa|tidak|gak|nggak|ga|yang|untuk|dengan|dong|sih|nih|kalau|kalo|udah|sudah|belum|masih|jangan|biar|pake|pakai|coba|cek|ubah|tambah|hapus|lanjut|bikin|buat)\b/gi,
    strong: /\b(tolong|makasih|terima kasih|mantap|kenapa|gimana|gak jalan|masih error)\b/i,
  },
  {
    code: 'es',
    name: 'Spanish',
    cues: /\b(hola|gracias|por favor|puedes|podr[ií]as|necesito|quiero|como|c[oó]mo|porque|por qu[eé]|archivo|c[oó]digo|arregla|cambia|agrega|elimina|funciona|tambien|tambi[eé]n|pero|para|con|una|este|esta|esto|aqu[ií])\b/gi,
    strong: /\b(gracias|por favor|podr[ií]as|c[oó]mo|tambi[eé]n|no funciona)\b/i,
  },
  {
    code: 'fr',
    name: 'French',
    cues: /\b(bonjour|merci|s'il vous pla[iî]t|s'il te pla[iî]t|peux-tu|pourrais-tu|besoin|comment|pourquoi|fichier|corrige|ajoute|supprime|fonctionne|avec|dans|pour|cette|mais|aussi|voil[aà]|parfait)\b/gi,
    strong: /\b(bonjour|merci|pourrais-tu|peux-tu|voil[aà]|ne marche pas)\b/i,
  },
  {
    code: 'de',
    name: 'German',
    cues: /\b(hallo|danke|bitte|kannst du|k[oö]nntest du|warum|wie|datei|fehler|beheben|[aä]ndern|hinzuf[uü]gen|l[oö]schen|funktioniert|nicht|mit|f[uü]r|und|aber|auch|hier|bitte)\b/gi,
    strong: /\b(danke|vielen dank|k[oö]nntest du|funktioniert nicht|hinzuf[uü]gen)\b/i,
  },
  {
    code: 'pt',
    name: 'Portuguese',
    cues: /\b(ol[aá]|obrigado|obrigada|valeu|pode|poderia|preciso|quero|como|porque|arquivo|c[oó]digo|corrija|adicione|remova|funciona|n[aã]o|tamb[eé]m|com|para|uma|isso|aqui)\b/gi,
    strong: /\b(obrigado|obrigada|valeu|n[aã]o funciona|tamb[eé]m)\b/i,
  },
  {
    code: 'nl',
    name: 'Dutch',
    cues: /\b(hallo|bedankt|dank je|alsjeblieft|kun je|waarom|hoe|bestand|fout|aanpassen|toevoegen|verwijderen|werkt|niet|met|voor|maar|ook|hier)\b/gi,
    strong: /\b(bedankt|alsjeblieft|alstublieft|dank je)\b/i,
  },
  {
    code: 'it',
    name: 'Italian',
    cues: /\b(ciao|grazie|per favore|puoi|potresti|come|perch[eé]|file|errore|aggiungi|rimuovi|funziona|non|con|per|questo|questa|anche|qui)\b/gi,
    strong: /\b(grazie|per favore|potresti|perch[eé])\b/i,
  },
  {
    code: 'pl',
    name: 'Polish',
    cues: /\b(cze[sś][cć]|dzi[eę]ki|dzi[eę]kuj[eę]|prosz[eę]|mo[zż]esz|dlaczego|jak|plik|b[lł][aą]d|napraw|dodaj|usu[nń]|dzia[lł]a|nie|ale|te[zż]|tutaj)\b/gi,
    strong: /\b(dzi[eę]ki|dzi[eę]kuj[eę]|prosz[eę]|mo[zż]esz)\b/i,
  },
  {
    code: 'tr',
    name: 'Turkish',
    cues: /\b(merhaba|te[sş]ekk[uü]r|sa[gğ]ol|l[uü]tfen|nas[iı]l|neden|dosya|hata|d[uü]zelt|ekle|sil|[cç]al[iı][sş]m[iı]yor|i[cç]in|ve|ama|burada)\b/gi,
    strong: /\b(merhaba|te[sş]ekk[uü]r|l[uü]tfen|[cç]al[iı][sş]m[iı]yor)\b/i,
  },
  {
    code: 'vi',
    name: 'Vietnamese',
    cues: /\b(xin ch[aà]o|c[aả]m [oơ]n|gi[uú]p m[iì]nh|l[aà]m [oơ]n|t[aạ]i sao|nh[uư] th[eế] n[aà]o|s[uử]a l[oỗ]i|th[eê]m|x[oó]a|kh[oô]ng ch[aạ]y|cho m[iì]nh|v[oớ]i)\b/gi,
    strong: /\b(c[aả]m [oơ]n|gi[uú]p m[iì]nh|s[uử]a l[oỗ]i|kh[oô]ng ch[aạ]y)\b/i,
  },
];

// Detect dominant natural language of a prompt without external deps 25/12/2026 00:47
function detectPromptLanguage(clean: string): { code: string; name: string } {
  // 1. Non-Latin scripts (require >=2 script chars to avoid stray symbols)
  if ((clean.match(/[\u3040-\u309F\u30A0-\u30FF]/g)?.length ?? 0) >= 2) {
    return { code: 'ja', name: 'Japanese' };
  }
  if ((clean.match(/[\uAC00-\uD7AF\u1100-\u11FF]/g)?.length ?? 0) >= 2) {
    return { code: 'ko', name: 'Korean' };
  }
  if ((clean.match(/[\u4E00-\u9FFF]/g)?.length ?? 0) >= 2) {
    return { code: 'zh', name: 'Chinese' };
  }
  if ((clean.match(/[\u0400-\u04FF]/g)?.length ?? 0) >= 2) {
    return { code: 'ru', name: 'Russian' };
  }
  if ((clean.match(/[\u0600-\u06FF]/g)?.length ?? 0) >= 2) {
    return { code: 'ar', name: 'Arabic' };
  }
  if ((clean.match(/[\u0900-\u097F]/g)?.length ?? 0) >= 2) {
    return { code: 'hi', name: 'Hindi' };
  }
  if ((clean.match(/[\u0E00-\u0E7F]/g)?.length ?? 0) >= 2) {
    return { code: 'th', name: 'Thai' };
  }

  // 2. Curated Latin-script lexicons (pick highest-scoring match above threshold)
  let best: { code: string; name: string; score: number } | null = null;
  for (const rule of LATIN_LANG_RULES) {
    const hits = clean.match(rule.cues)?.length ?? 0;
    const hasStrong = rule.strong.test(clean);
    if (hits >= 2 || hasStrong) {
      const score = hits + (hasStrong ? 1.5 : 0);
      if (!best || score > best.score) {
        best = { code: rule.code, name: rule.name, score };
      }
    }
  }
  if (best) return { code: best.code, name: best.name };

  return { code: 'en', name: 'English' };
}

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
        languageMix: {
          englishPercent: 100,
          indonesianPercent: 0,
          languages: [{ code: 'en', name: 'English', percent: 100 }],
          label: 'English-First Builder',
        },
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
  const languageCounts = new Map<string, { name: string; count: number }>();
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

    // Multilingual prompt detection
    const detectedLang = detectPromptLanguage(clean);
    const prevLang = languageCounts.get(detectedLang.code);
    languageCounts.set(detectedLang.code, {
      name: detectedLang.name,
      count: (prevLang?.count ?? 0) + 1,
    });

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

  const sortedLangs = [...languageCounts.entries()]
    .map(([code, info]) => ({
      code,
      name: info.name,
      percent: Math.round((info.count / n) * 1000) / 10,
    }))
    .sort((a, b) => b.percent - a.percent);

  const languages: LanguageMixEntry[] =
    sortedLangs.length <= 5
      ? sortedLangs
      : [
          ...sortedLangs.slice(0, 4),
          {
            code: 'other',
            name: 'Other',
            percent:
              Math.round(
                sortedLangs.slice(4).reduce((sum, item) => sum + item.percent, 0) * 10,
              ) / 10,
          },
        ];

  const englishPercent = sortedLangs.find((l) => l.code === 'en')?.percent ?? 0;
  const indonesianPercent = sortedLangs.find((l) => l.code === 'id')?.percent ?? 0;

  const primary = languages[0] ?? { code: 'en', name: 'English', percent: 100 };
  const secondary = languages[1];
  const significantCount = languages.filter((l) => l.percent >= 8 && l.code !== 'other').length;

  let langLabel = `${primary.name}-First Builder`;
  if (significantCount >= 3) {
    langLabel = 'Polyglot Prompter';
  } else if (secondary && secondary.percent >= 12) {
    langLabel = `Bilingual ${primary.name} + ${secondary.name} Switcher`;
  } else if (secondary && secondary.percent >= 3) {
    langLabel = `${primary.name} + Occasional ${secondary.name}`;
  }

  const languageMix: LanguageMixStats = {
    englishPercent,
    indonesianPercent,
    languages: languages.length > 0 ? languages : [{ code: 'en', name: 'English', percent: 100 }],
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
