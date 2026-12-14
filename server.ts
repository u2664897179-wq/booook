import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import multer from 'multer';
import mammoth from 'mammoth';
import JSZip from 'jszip';
import { extractText, getMeta } from 'unpdf';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AdventureSave,
  BookDefinition,
  DiceRollRecord,
  GameSettings,
  PlayerCharacter,
  SuggestedAction,
} from './src/types/game.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024, // 20 MB max
  },
});

const CORE_SAFETY_AND_PRIVACY_RULES = `
CRITICAL CONTENT, SAFETY & SMOOTH-GAMEPLAY MANDATES (NEVER VIOLATE):
1. ZERO SEXUAL CONTENT: Never generate, suggest, or steer any scene toward sexual, explicit, or inappropriate themes. Keep all scenes suitable for adventurous literary readers.
2. NON-GRAPHIC VIOLENCE: Keep peril, tension, and conflict dramatic without graphic violence or gore.
3. STRICT PRIVACY RULE: Conversations must remain strictly inside the fictional story world. Characters and the narrator must NEVER ask the player for real home addresses, phone numbers, passwords, email addresses, private family details, real-world personal secrets, or any sensitive personal information.
4. HANDLE ANY PLAYER INPUT SMOOTHLY: No matter what the player types—unexpected jokes, gibberish, modern slang, out-of-character remarks, stubborn refusal, chaotic ideas, or intense moments—NEVER break character, refuse to continue, or output an error. Always weave a natural, story-consistent, non-judgmental response in-world (for example, characters react with confusion, dry wit, skepticism, or curiosity and gently steer the scene forward).
5. CHARACTER INDEPENDENCE: NPCs have distinct personalities, opinions, goals, and memories. Characters must NOT automatically agree with or like the player. They can disagree, challenge decisions, refuse cooperation, hold grudges, become rivals, or warm up gradually when earned.
6. KNOWLEDGE SEPARATION: Clearly distinguish between what the player has witnessed, what individual characters know privately, and what remains an unresolved mystery.
7. COPYRIGHT & HONESTY: Never reproduce substantial passages or full chapters from copyrighted works. If a custom book only provided title/description metadata, never claim to have read the entire book—frame the adventure honestly as inspired by the book's premise.
`.trim();

function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function sanitizePlayerText(input: unknown, maxLen = 1500): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function safeParseJson<T>(rawText: string | undefined, fallback: T): T {
  if (!rawText || typeof rawText !== 'string') return fallback;
  const trimmed = rawText.trim();
  if (!trimmed) return fallback;

  // Strip optional markdown code fences
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(unfenced) as T;
  } catch {
    // Attempt extracting outermost JSON object if surrounded by extra prose
    const firstBrace = unfenced.indexOf('{');
    const lastBrace = unfenced.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(unfenced.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('500') ||
    msg.includes('unavailable') ||
    msg.includes('timeout') ||
    msg.includes('econnreset') ||
    msg.includes('fetch failed') ||
    msg.includes('rate limit')
  );
}

function formatReadableApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (lower.includes('gemini_api_key') || lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 401,
      message: 'Please check your Gemini API key in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'The storyteller is temporarily busy due to rate limits. Please try again in a moment.',
    };
  }
  return {
    status: 502,
    message: raw || 'The storyteller encountered a temporary connection issue. Please try again.',
  };
}

async function generateWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0],
  retries = 2
) {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await ai.models.generateContent(params);
      return response;
    } catch (err) {
      lastErr = err;
      if (attempt < retries && isTransientError(err)) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function sampleBookText(fullText: string, maxChars = 42000): string {
  const cleaned = fullText.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxChars) return cleaned;
  const third = Math.floor(maxChars / 3);
  const start = cleaned.slice(0, third);
  const midStart = Math.floor(cleaned.length / 2 - third / 2);
  const middle = cleaned.slice(midStart, midStart + third);
  const end = cleaned.slice(cleaned.length - third);
  return `${start}\n\n[... MIDDLE SECTION EXCERPT ...]\n\n${middle}\n\n[... LATER SECTION EXCERPT ...]\n\n${end}`;
}

function decodeTextBuffer(buffer: Buffer): string {
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    return buffer.slice(2).toString('utf16le');
  }
  const utf8 = buffer.toString('utf8').replace(/^\uFEFF/, '');
  return utf8.replace(/\u0000/g, '');
}

async function extractEpubText(buffer: Buffer): Promise<{
  text: string;
  title?: string;
  author?: string;
  chaptersDetected: number;
}> {
  const zip = await JSZip.loadAsync(buffer);
  let title: string | undefined;
  let author: string | undefined;

  const fileNames = Object.keys(zip.files).filter((name) => !zip.files[name].dir);
  const fileLookup = new Map<string, string>();
  fileNames.forEach((name) => fileLookup.set(name.toLowerCase(), name));

  const opfFile = fileNames.find((name) => name.toLowerCase().endsWith('.opf'));
  let orderedHtmlFiles: string[] = [];

  if (opfFile) {
    const opfContent = await zip.files[opfFile].async('string');
    const titleMatch = opfContent.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i);
    const authorMatch = opfContent.match(/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/i);
    if (titleMatch?.[1]) title = stripHtmlToText(titleMatch[1]);
    if (authorMatch?.[1]) author = stripHtmlToText(authorMatch[1]);

    const opfDir = path.posix.dirname(opfFile);
    const baseDir = opfDir === '.' ? '' : opfDir;
    const itemMap = new Map<string, string>();
    const itemRegex = /<item\b([^>]*?)>/gi;
    let m: RegExpExecArray | null;
    while ((m = itemRegex.exec(opfContent)) !== null) {
      const attrs = m[1];
      const idM = attrs.match(/\bid=["']([^"']+)["']/i);
      const hrefM = attrs.match(/\bhref=["']([^"']+)["']/i);
      if (idM && hrefM) {
        let decodedHref = hrefM[1];
        try {
          decodedHref = decodeURIComponent(hrefM[1]);
        } catch {
          // keep raw href if malformed URI
        }
        const joined = path.posix.normalize(
          baseDir ? `${baseDir}/${decodedHref}` : decodedHref
        );
        const matchedFile =
          (zip.files[joined] && joined) || fileLookup.get(joined.toLowerCase());
        if (matchedFile) {
          itemMap.set(idM[1], matchedFile);
        }
      }
    }

    const spineRegex = /<itemref\b[^>]*\bidref=["']([^"']+)["'][^>]*>/gi;
    let s: RegExpExecArray | null;
    while ((s = spineRegex.exec(opfContent)) !== null) {
      const resolved = itemMap.get(s[1]);
      if (resolved && zip.files[resolved]) {
        orderedHtmlFiles.push(resolved);
      }
    }
  }

  if (orderedHtmlFiles.length === 0) {
    orderedHtmlFiles = fileNames
      .filter((name) => /\.(xhtml|html|htm)$/i.test(name))
      .sort();
  }

  const chunks: string[] = [];
  for (const filePath of orderedHtmlFiles) {
    const html = await zip.files[filePath].async('string');
    const txt = stripHtmlToText(html);
    if (txt.length > 40) {
      chunks.push(txt);
    }
  }

  return {
    text: chunks.join('\n\n'),
    title,
    author,
    chaptersDetected: chunks.length,
  };
}

function summarizeRecentEntries(entries: AdventureSave['entries'] = [], limit = 12): string {
  if (!Array.isArray(entries)) return '';
  return entries
    .slice(-limit)
    .map((e) => {
      if (!e || typeof e.text !== 'string') return '';
      if (e.type === 'player') return `PLAYER: ${e.text}`;
      if (e.type === 'dialogue') return `${e.speaker || 'NPC'}: "${e.text}"`;
      if (e.type === 'dice' && e.diceRoll) {
        return `[DICE ${e.diceRoll.skill}: rolled ${e.diceRoll.roll}+${e.diceRoll.modifier}=${e.diceRoll.total} vs DC ${e.diceRoll.dc} -> ${e.diceRoll.outcome}]`;
      }
      if (e.type === 'chapter') return `[CHAPTER] ${e.text}`;
      return `GM: ${e.text}`;
    })
    .filter(Boolean)
    .join('\n');
}

function summarizeNpcState(npcs: AdventureSave['npcs'] = []): string {
  if (!Array.isArray(npcs)) return '';
  return npcs
    .map(
      (n) =>
        `- id="${n.id}", name="${n.name}" (${n.role}), present=${Boolean(n.isPresent)}, relationship=${n.relationshipType} (affinity ${n.affinity}/100). Personality: ${n.personality}. Goals: ${n.goals}. Recent memories: ${(n.memories || []).slice(-3).join(' | ')}`
    )
    .join('\n');
}

function normalizeSuggestedActions(
  raw: unknown,
  playerSkills: Record<string, number>
): SuggestedAction[] {
  if (!Array.isArray(raw)) return [];
  const skillKeys = Object.keys(playerSkills || {});
  const labels = ['A', 'B', 'C', 'D'];

  return raw
    .slice(0, 4)
    .map((item, idx): SuggestedAction | null => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const text = typeof obj.text === 'string' ? obj.text.trim() : '';
      if (!text) return null;

      const label =
        typeof obj.label === 'string' && obj.label.trim()
          ? obj.label.trim().slice(0, 3)
          : labels[idx] || String(idx + 1);

      let skillCheck: SuggestedAction['skillCheck'] | undefined;
      if (obj.skillCheck && typeof obj.skillCheck === 'object') {
        const sc = obj.skillCheck as Record<string, unknown>;
        const rawSkill = typeof sc.skill === 'string' ? sc.skill.trim() : '';
        if (rawSkill) {
          const matched =
            skillKeys.find((k) => k.toLowerCase() === rawSkill.toLowerCase()) ||
            rawSkill;
          const rawDc = Number(sc.dc);
          const dc = Number.isFinite(rawDc) && rawDc >= 5 && rawDc <= 25 ? Math.round(rawDc) : 12;
          skillCheck = { skill: matched, dc };
        }
      }

      return { label, text, ...(skillCheck ? { skillCheck } : {}) };
    })
    .filter((x): x is SuggestedAction => x !== null);
}

function normalizeDialogueLines(raw: unknown): { speaker: string; text: string }[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((line) => {
      if (!line || typeof line !== 'object') return null;
      const l = line as Record<string, unknown>;
      const speaker = typeof l.speaker === 'string' ? l.speaker.trim() : '';
      const text = typeof l.text === 'string' ? l.text.trim() : '';
      if (!speaker || !text) return null;
      return { speaker, text };
    })
    .filter((x): x is { speaker: string; text: string } => x !== null);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Handle malformed JSON request bodies smoothly
  app.use(
    (
      err: Error & { status?: number; type?: string },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err && (err.type === 'entity.parse.failed' || err.status === 400)) {
        return res.status(400).json({ error: 'Invalid request format.' });
      }
      if (err && err.type === 'entity.too.large') {
        return res.status(413).json({ error: 'Request payload is too large.' });
      }
      return next(err);
    }
  );

  // 1. Search Google Books API
  app.get('/api/books/search', async (req, res) => {
    try {
      const q = sanitizePlayerText(req.query.q, 200);
      if (!q) {
        return res.status(400).json({ error: 'Please enter a valid book title, author, or series.' });
      }

      const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=12&printType=books`;
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        return res.status(502).json({
          error: `Book catalog lookup returned status ${response.status}. Please try again shortly.`,
        });
      }

      const data = (await response.json()) as {
        items?: Array<{
          id: string;
          volumeInfo?: {
            title?: string;
            subtitle?: string;
            authors?: string[];
            publisher?: string;
            publishedDate?: string;
            description?: string;
            pageCount?: number;
            categories?: string[];
            imageLinks?: { thumbnail?: string; smallThumbnail?: string };
          };
        }>;
      };

      const books = (data.items ?? []).map((item) => {
        const v = item.volumeInfo ?? {};
        const rawCover = v.imageLinks?.thumbnail || v.imageLinks?.smallThumbnail || '';
        const coverUrl = rawCover ? rawCover.replace(/^http:/i, 'https:') : '';
        const cleanDesc = v.description
          ? stripHtmlToText(v.description)
          : 'No publisher synopsis available for this edition.';
        return {
          googleId: item.id,
          title: v.subtitle ? `${v.title ?? 'Untitled'}: ${v.subtitle}` : (v.title ?? 'Untitled'),
          author: (v.authors ?? ['Unknown Author']).join(', '),
          description: cleanDesc,
          publicationInfo: [v.publisher, v.publishedDate, v.pageCount ? `${v.pageCount} pages` : '']
            .filter(Boolean)
            .join(' · '),
          categories: v.categories ?? [],
          coverUrl,
        };
      });

      return res.json({ books });
    } catch (err) {
      console.error('Google Books search failed:', err);
      return res.status(500).json({ error: 'Unable to reach the book search catalog right now.' });
    }
  });

  // 2. Extract readable text from private uploaded file (PDF, TXT, EPUB, DOCX)
  app.post('/api/books/extract', (req, res) => {
    upload.single('bookFile')(req, res, async (uploadErr) => {
      if (uploadErr) {
        if (uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({
            error: 'This file exceeds the 20 MB private upload limit. Please try a smaller file.',
          });
        }
        return res.status(400).json({ error: 'File upload could not be processed.' });
      }

      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: 'No file was attached.' });
      }

      const originalName = file.originalname || 'uploaded_book';
      const ext = path.extname(originalName).toLowerCase();
      const allowedExts = ['.txt', '.pdf', '.epub', '.docx'];
      if (!allowedExts.includes(ext)) {
        return res.status(415).json({
          error: `Unsupported format "${ext || 'unknown'}". Supported formats: PDF, TXT, EPUB, and DOCX.`,
        });
      }

      try {
        let extractedText = '';
        let detectedTitle = '';
        let detectedAuthor = '';
        let chaptersDetected = 1;

        if (ext === '.txt') {
          extractedText = decodeTextBuffer(file.buffer).trim();
        } else if (ext === '.docx') {
          const result = await mammoth.extractRawText({ buffer: file.buffer });
          extractedText = (result.value || '').trim();
        } else if (ext === '.epub') {
          const epub = await extractEpubText(file.buffer);
          extractedText = epub.text;
          detectedTitle = epub.title || '';
          detectedAuthor = epub.author || '';
          chaptersDetected = epub.chaptersDetected || 1;
        } else if (ext === '.pdf') {
          const data = new Uint8Array(file.buffer);
          const [{ text, totalPages }, meta] = await Promise.all([
            extractText(data, { mergePages: true }),
            getMeta(data).catch(() => ({ info: {} as Record<string, string | undefined> })),
          ]);
          extractedText = (text || '').trim();
          chaptersDetected = totalPages || 1;
          if (meta?.info?.Title && typeof meta.info.Title === 'string') {
            detectedTitle = meta.info.Title;
          }
          if (meta?.info?.Author && typeof meta.info.Author === 'string') {
            detectedAuthor = meta.info.Author;
          }
        }

        if (!extractedText || extractedText.replace(/\s+/g, '').length < 80) {
          return res.status(422).json({
            error:
              'Readable text could not be extracted from this file (it may be empty, encrypted, or a scanned image-only PDF). Please try another text-based file.',
          });
        }

        const wordCount = extractedText.split(/\s+/).filter(Boolean).length;
        const sampledText = sampleBookText(extractedText, 42000);

        return res.json({
          ok: true,
          fileName: originalName,
          format: ext.replace('.', '').toUpperCase(),
          detectedTitle,
          detectedAuthor,
          characterCount: extractedText.length,
          wordCount,
          chaptersDetected,
          sampledText,
        });
      } catch (err) {
        console.error('Document extraction error:', err);
        return res.status(422).json({
          error:
            'We could not read the contents of this file. It may be corrupted, password-protected, or malformed.',
        });
      }
    });
  });

  // 3. Analyze extracted book text into structured RPG world (Option B)
  app.post('/api/books/analyze', async (req, res) => {
    try {
      const { sampledText, fallbackTitle, fallbackAuthor } = req.body as {
        sampledText?: string;
        fallbackTitle?: string;
        fallbackAuthor?: string;
      };

      if (!sampledText || typeof sampledText !== 'string' || sampledText.trim().length < 80) {
        return res.status(400).json({ error: 'Insufficient extracted text to analyze.' });
      }

      const ai = getAiClient();
      const response = await generateWithRetry(ai, {
        model: MODEL_NAME,
        contents: `Analyze this private book excerpt to prepare an interactive tabletop RPG setting.
Fallback Title hint: ${sanitizePlayerText(fallbackTitle, 150) || 'Unknown'}
Fallback Author hint: ${sanitizePlayerText(fallbackAuthor, 150) || 'Unknown'}

BOOK EXCERPT (for private user-directed RPG world setup only — do NOT quote long passages verbatim):
${sampledText.slice(0, 42000)}`,
        config: {
          systemInstruction: `${CORE_SAFETY_AND_PRIVACY_RULES}
You are a literary RPG architect. Extract structured world-building data from the provided book excerpt so the user can step into it as a new character.
Summarize in your own words; never copy long verbatim passages. Ensure every character has distinct personality, opinions, goals, motivations, and an appropriate initial relationship (Neutrality, Trust, etc.).`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              author: { type: Type.STRING },
              genre: { type: Type.STRING },
              setting: { type: Type.STRING },
              description: { type: Type.STRING },
              difficulty: {
                type: Type.STRING,
                description: 'One of: Gentle, Balanced, Challenging, Perilous',
              },
              mainConflict: { type: Type.STRING },
              themes: { type: Type.ARRAY, items: { type: Type.STRING } },
              characters: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    role: { type: Type.STRING },
                    personality: { type: Type.STRING },
                    opinions: { type: Type.STRING },
                    goals: { type: Type.STRING },
                    motivations: { type: Type.STRING },
                    initialRelationship: {
                      type: Type.STRING,
                      description:
                        'One of: Friendship, Trust, Respect, Rivalry, Dislike, Neutrality',
                    },
                    initialAffinity: { type: Type.INTEGER },
                    initialMemory: { type: Type.STRING },
                    accentColor: { type: Type.STRING },
                  },
                  required: [
                    'name',
                    'role',
                    'personality',
                    'opinions',
                    'goals',
                    'motivations',
                    'initialRelationship',
                    'initialAffinity',
                    'initialMemory',
                    'accentColor',
                  ],
                },
              },
              locations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    description: { type: Type.STRING },
                  },
                  required: ['name', 'description'],
                },
              },
              importantEvents: { type: Type.ARRAY, items: { type: Type.STRING } },
              keyObjects: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    description: { type: Type.STRING },
                  },
                  required: ['name', 'description'],
                },
              },
              storyRules: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'title',
              'author',
              'genre',
              'setting',
              'description',
              'difficulty',
              'mainConflict',
              'themes',
              'characters',
              'locations',
              'importantEvents',
              'keyObjects',
              'storyRules',
            ],
          },
        },
      });

      const parsed = safeParseJson<Record<string, unknown>>(response.text, {});
      if (!parsed || Object.keys(parsed).length === 0) {
        return res.status(502).json({
          error: 'Could not interpret the extracted text into characters and locations. Please try again.',
        });
      }
      return res.json({ analysis: parsed });
    } catch (err) {
      console.error('Book analysis failed:', err);
      const { status, message } = formatReadableApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  // 4. Build Adventure Blueprint from Search Metadata Only (Option A)
  app.post('/api/books/from-metadata', async (req, res) => {
    try {
      const { title, author, description, categories, publicationInfo } = req.body as {
        title?: string;
        author?: string;
        description?: string;
        categories?: string[];
        publicationInfo?: string;
      };

      const safeTitle = sanitizePlayerText(title, 200);
      if (!safeTitle) {
        return res.status(400).json({ error: 'Book title is required.' });
      }

      const ai = getAiClient();
      const response = await generateWithRetry(ai, {
        model: MODEL_NAME,
        contents: `Create an interactive RPG world blueprint inspired ONLY by the following public catalog metadata.
IMPORTANT: You have NOT read the full book text—only this title, author, categories, and synopsis. Frame the setting, characters, and locations honestly around what is known from this premise without pretending to have read unseen chapters.

Title: ${safeTitle}
Author: ${sanitizePlayerText(author, 150) || 'Unknown'}
Categories: ${(Array.isArray(categories) ? categories : []).join(', ') || 'Fiction'}
Publication: ${sanitizePlayerText(publicationInfo, 150) || 'Unknown'}
Catalog Synopsis: ${sanitizePlayerText(description, 2500) || 'No description available.'}`,
        config: {
          systemInstruction: `${CORE_SAFETY_AND_PRIVACY_RULES}
Build a cohesive, playable literary RPG world inspired solely by the provided metadata. Never claim to have read the full book if only a short description was provided.`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              setting: { type: Type.STRING },
              genre: { type: Type.STRING },
              difficulty: { type: Type.STRING },
              mainConflict: { type: Type.STRING },
              themes: { type: Type.ARRAY, items: { type: Type.STRING } },
              characters: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    role: { type: Type.STRING },
                    personality: { type: Type.STRING },
                    opinions: { type: Type.STRING },
                    goals: { type: Type.STRING },
                    motivations: { type: Type.STRING },
                    initialRelationship: { type: Type.STRING },
                    initialAffinity: { type: Type.INTEGER },
                    initialMemory: { type: Type.STRING },
                    accentColor: { type: Type.STRING },
                  },
                  required: [
                    'name',
                    'role',
                    'personality',
                    'opinions',
                    'goals',
                    'motivations',
                    'initialRelationship',
                    'initialAffinity',
                    'initialMemory',
                    'accentColor',
                  ],
                },
              },
              locations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    description: { type: Type.STRING },
                  },
                  required: ['name', 'description'],
                },
              },
              keyObjects: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    description: { type: Type.STRING },
                  },
                  required: ['name', 'description'],
                },
              },
              storyRules: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'setting',
              'genre',
              'difficulty',
              'mainConflict',
              'themes',
              'characters',
              'locations',
              'keyObjects',
              'storyRules',
            ],
          },
        },
      });

      const parsed = safeParseJson<Record<string, unknown>>(response.text, {});
      if (!parsed || Object.keys(parsed).length === 0) {
        return res.status(502).json({
          error: 'Could not generate a world blueprint from this book catalog entry. Please try again.',
        });
      }
      return res.json({ blueprint: parsed });
    } catch (err) {
      console.error('Metadata world creation failed:', err);
      const { status, message } = formatReadableApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  // 5. Organize Author's Custom Book without taking control away (Option C)
  app.post('/api/books/organize', async (req, res) => {
    try {
      const { draft } = req.body as { draft?: Partial<BookDefinition> };
      if (!draft || (!draft.title && !draft.description && !draft.userChapters?.length)) {
        return res.status(400).json({ error: 'Please provide at least a title, synopsis, or chapter notes.' });
      }

      const ai = getAiClient();
      const response = await generateWithRetry(ai, {
        model: MODEL_NAME,
        contents: `An author is creating an original interactive book. Help organize their notes into clean RPG entities (characters, locations, organisations, objects, events, story rules) WITHOUT altering their plot or overwriting their creative voice. Respect everything the author already wrote.

Author Draft:
${JSON.stringify(draft, null, 2).slice(0, 30000)}`,
        config: {
          systemInstruction: `${CORE_SAFETY_AND_PRIVACY_RULES}
You are an assistant editor helping an author organize their original world notes. Preserve the author's names, chapters, and vision.`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestedThemes: { type: Type.ARRAY, items: { type: Type.STRING } },
              characters: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    role: { type: Type.STRING },
                    personality: { type: Type.STRING },
                    opinions: { type: Type.STRING },
                    goals: { type: Type.STRING },
                    motivations: { type: Type.STRING },
                    initialRelationship: { type: Type.STRING },
                    initialAffinity: { type: Type.INTEGER },
                    initialMemory: { type: Type.STRING },
                    accentColor: { type: Type.STRING },
                  },
                  required: [
                    'name',
                    'role',
                    'personality',
                    'opinions',
                    'goals',
                    'motivations',
                    'initialRelationship',
                    'initialAffinity',
                    'initialMemory',
                    'accentColor',
                  ],
                },
              },
              locations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    description: { type: Type.STRING },
                  },
                  required: ['name', 'description'],
                },
              },
              keyObjects: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    description: { type: Type.STRING },
                  },
                  required: ['name', 'description'],
                },
              },
              importantEvents: { type: Type.ARRAY, items: { type: Type.STRING } },
              storyRules: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'suggestedThemes',
              'characters',
              'locations',
              'keyObjects',
              'importantEvents',
              'storyRules',
            ],
          },
        },
      });

      const parsed = safeParseJson<Record<string, unknown>>(response.text, {});
      return res.json({ organized: parsed });
    } catch (err) {
      console.error('Organize custom book failed:', err);
      const { status, message } = formatReadableApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  // 6. Start a New Adventure Scene (AI Game Master)
  app.post('/api/gm/start', async (req, res) => {
    try {
      const { book, player, settings } = req.body as {
        book: BookDefinition;
        player: PlayerCharacter;
        settings?: GameSettings;
      };

      if (!book || !player?.firstName) {
        return res.status(400).json({ error: 'Book and player character details are required.' });
      }

      const ai = getAiClient();
      const isPercy = book.id === 'book-percy-jackson';
      const isLotf = book.id === 'book-lord-of-the-flies';
      const safeName = sanitizePlayerText(player.firstName, 40) || 'Traveler';

      const prompt = `Begin Chapter 1 of an interactive tabletop RPG inside the book "${sanitizePlayerText(book.title, 200)}" by ${sanitizePlayerText(book.author, 150)}.

BOOK WORLD:
- Genre: ${book.genre || 'Fiction'}
- Setting: ${book.setting || 'A vivid story world'}
- Main Conflict: ${book.mainConflict || book.description}
- Themes: ${(book.themes || []).join(', ')}
- Story Rules: ${(book.storyRules || []).join(' | ')}
${book.metadataOnlyNote ? `- Metadata Notice: ${book.metadataOnlyNote}` : ''}
${book.userChapters?.length ? `- Author's Opening Chapters:\n${book.userChapters.map((c) => `Chapter "${c.title}": ${c.content.slice(0, 1500)}`).join('\n')}` : ''}

LOCATIONS AVAILABLE:
${(book.locations || []).map((l) => `- ${l.name}: ${l.description}`).join('\n') || '- Opening Scene'}

CHARACTERS:
${(book.characters || []).map((c) => `- id="${c.id}" ${c.name} (${c.role}): ${c.personality} | Goals: ${c.goals}`).join('\n') || '- Companion'}

PLAYER CHARACTER:
- Name: ${safeName}
- Appearance: ${player.appearance?.hair || ''}, ${player.appearance?.eyes || ''}, ${player.appearance?.build || ''}, ${player.appearance?.distinguishingTrait || ''}
- Clothing: ${player.clothing || 'Travel clothes'}
- Personality: ${player.personality || 'Curious'}
- Strengths: ${(player.strengths || []).join(', ')}
- Weaknesses: ${(player.weaknesses || []).join(', ')}
- Preferred Approach: ${player.preferredApproach}
- Skills: ${JSON.stringify(player.skills || {})}

INSTRUCTIONS:
1. Introduce ${safeName} naturally into the opening situation of the world without replacing canonical characters.
${isLotf ? '2. Place the player on the Lagoon Beach shortly after the crash/evacuation as stranded children gather around the conch and debate leadership and survival.' : ''}
${isPercy ? '2. Place the player arriving at Camp Half-Blood as an unclaimed demigod meeting Chiron, Grover, Percy, Annabeth, or Luke, with hints of an unanswered godly heritage.' : ''}
3. Describe the environment vividly (${settings?.narrativeStyle || 'Balanced'} style), include 1-2 brief character lines showing distinct attitudes (not automatic friendliness), set 2 initial objectives and 2 unresolved mysteries, grant 2 starting inventory items suited to the world, and provide 4 suggested choices (A, B, C, D) where meaningful ones include a skillCheck (skill name matching player skills + DC between 9 and 15).`;

      const response = await generateWithRetry(ai, {
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction: `${CORE_SAFETY_AND_PRIVACY_RULES}
You are the Game Master and Character Controller for "Bookbound: Your Story". Create immersive, literary interactive RPG scenes where the player's choices truly shape events.`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              chapterTitle: { type: Type.STRING },
              startingLocation: { type: Type.STRING },
              openingNarration: { type: Type.STRING },
              dialogueLines: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    speaker: { type: Type.STRING },
                    text: { type: Type.STRING },
                  },
                  required: ['speaker', 'text'],
                },
              },
              presentNpcIds: { type: Type.ARRAY, items: { type: Type.STRING } },
              starterInventory: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    category: {
                      type: Type.STRING,
                      description: 'Item | Tool | Equipment | Quest Object | Special Object',
                    },
                    description: { type: Type.STRING },
                    useHint: { type: Type.STRING },
                  },
                  required: ['name', 'category', 'description', 'useHint'],
                },
              },
              objectives: { type: Type.ARRAY, items: { type: Type.STRING } },
              mysteries: { type: Type.ARRAY, items: { type: Type.STRING } },
              suggestedActions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    text: { type: Type.STRING },
                    skillCheck: {
                      type: Type.OBJECT,
                      properties: {
                        skill: { type: Type.STRING },
                        dc: { type: Type.INTEGER },
                      },
                    },
                  },
                  required: ['label', 'text'],
                },
              },
            },
            required: [
              'chapterTitle',
              'startingLocation',
              'openingNarration',
              'dialogueLines',
              'presentNpcIds',
              'starterInventory',
              'objectives',
              'mysteries',
              'suggestedActions',
            ],
          },
        },
      });

      const rawOpening = safeParseJson<Record<string, unknown>>(response.text, {});
      if (!rawOpening || !rawOpening.openingNarration) {
        return res.status(502).json({
          error: 'Could not generate the opening chapter. Please try entering this world again.',
        });
      }

      const opening = {
        chapterTitle:
          typeof rawOpening.chapterTitle === 'string' && rawOpening.chapterTitle.trim()
            ? rawOpening.chapterTitle.trim()
            : 'Arrival',
        startingLocation:
          typeof rawOpening.startingLocation === 'string' && rawOpening.startingLocation.trim()
            ? rawOpening.startingLocation.trim()
            : book.locations?.[0]?.name || 'Opening Scene',
        openingNarration: String(rawOpening.openingNarration),
        dialogueLines: normalizeDialogueLines(rawOpening.dialogueLines),
        presentNpcIds: Array.isArray(rawOpening.presentNpcIds)
          ? rawOpening.presentNpcIds.filter((x): x is string => typeof x === 'string')
          : [],
        starterInventory: Array.isArray(rawOpening.starterInventory)
          ? rawOpening.starterInventory
          : [],
        objectives: Array.isArray(rawOpening.objectives)
          ? rawOpening.objectives.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          : [],
        mysteries: Array.isArray(rawOpening.mysteries)
          ? rawOpening.mysteries.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          : [],
        suggestedActions: normalizeSuggestedActions(
          rawOpening.suggestedActions,
          player.skills || {}
        ),
      };

      return res.json({ opening });
    } catch (err) {
      console.error('GM start failed:', err);
      const { status, message } = formatReadableApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  // 7. Advance Adventure Turn (AI Game Master)
  app.post('/api/gm/turn', async (req, res) => {
    try {
      const { adventure, playerAction, diceRoll, usedItemName, settings } = req.body as {
        adventure: AdventureSave;
        playerAction: string;
        diceRoll?: DiceRollRecord;
        usedItemName?: string;
        settings?: GameSettings;
      };

      const safeAction = sanitizePlayerText(playerAction, 1500);
      if (!adventure || !adventure.bookSnapshot || !adventure.player || !safeAction) {
        return res.status(400).json({ error: 'Please enter an action or response to continue.' });
      }

      const ai = getAiClient();
      const isPercy = adventure.bookId === 'book-percy-jackson';

      const buildTurnPrompt = (actionLine: string) => `Resolve the player's action in "${adventure.bookSnapshot.title}" (Chapter ${adventure.currentChapter}: ${adventure.chapterTitle}).

CURRENT LOCATION: ${adventure.currentLocation}
PLAYER: ${adventure.player.firstName} (Approach: ${adventure.player.preferredApproach}, Personality: ${adventure.player.personality}, Strengths: ${(adventure.player.strengths || []).join(', ')}, Weaknesses: ${(adventure.player.weaknesses || []).join(', ')})
SKILLS: ${JSON.stringify(adventure.player.skills || {})}
INVENTORY: ${(adventure.inventory || []).map((i) => `${i.name} (${i.category})`).join(', ') || 'Empty'}
CURRENT OBJECTIVES: ${(adventure.objectives || []).join(' | ') || 'None'}
UNRESOLVED MYSTERIES: ${(adventure.mysteries || []).join(' | ') || 'None'}
PAST IMPORTANT DECISIONS: ${(adventure.importantDecisions || []).slice(-8).join(' | ') || 'None yet'}
WORLD FLAGS: ${JSON.stringify(adventure.worldFlags || {})}

NPC STATES:
${summarizeNpcState(adventure.npcs)}

RECENT STORY LOG:
${summarizeRecentEntries(adventure.entries, 12)}

PLAYER ACTION THIS TURN:
"${actionLine}"
${usedItemName ? `PLAYER USED INVENTORY ITEM: "${sanitizePlayerText(usedItemName, 120)}"` : ''}
${diceRoll ? `DICE CHECK RESULT: Skill=${diceRoll.skill}, d20=${diceRoll.roll}, Modifier=+${diceRoll.modifier}, Total=${diceRoll.total} vs DC ${diceRoll.dc} -> ${diceRoll.outcome}` : ''}

GAME MASTER GUIDELINES:
- Respond naturally, smoothly, and dynamically no matter what the player typed (even if quirky, surprising, silent, humorous, skeptical, or off-beat—always keep the story coherent and in-world).
- Honor the dice outcome if a dice check occurred (Failure brings genuine setbacks or social friction; Critical Success grants unexpected insight or momentum).
- Update NPC relationships gradually (affinityDelta typically between -15 and +15) and record concrete memories of what the player just did. Remember: characters do not automatically agree with the player.
- Advance to a new chapter ONLY when a major story turning point occurs (set chapterTransition only if appropriate, otherwise omit it).
${isPercy ? '- If the player’s actions strongly reveal an Olympian heritage (e.g., wisdom/strategy -> Athena, sea/storms -> Poseidon, trickery/travel -> Hermes, forge/craft -> Hephaestus, music/archery/sun -> Apollo, nature/harvest -> Demeter, courage/combat -> Ares) and godlyParent is still "Undetermined", you may reveal or hint at their claiming via worldFlagUpdates: [{ key: "godlyParent", value: "<God Name>" }].' : ''}
- Narrative style preference: ${settings?.narrativeStyle || 'Balanced'}.
- Always provide 3 to 4 crisp, meaningful suggested next actions (labels A, B, C, D) tailored to the new situation, with skillCheck where a challenge arises.`;

      const turnSchema = {
        type: Type.OBJECT,
        properties: {
          narration: { type: Type.STRING },
          dialogueLines: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                speaker: { type: Type.STRING },
                text: { type: Type.STRING },
              },
              required: ['speaker', 'text'],
            },
          },
          npcUpdates: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                relationshipType: {
                  type: Type.STRING,
                  description:
                    'Friendship | Trust | Respect | Rivalry | Dislike | Neutrality',
                },
                affinityDelta: { type: Type.INTEGER },
                newMemory: { type: Type.STRING },
                lastReaction: { type: Type.STRING },
                isPresent: { type: Type.BOOLEAN },
              },
              required: [
                'id',
                'relationshipType',
                'affinityDelta',
                'newMemory',
                'lastReaction',
                'isPresent',
              ],
            },
          },
          inventoryAdded: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                category: { type: Type.STRING },
                description: { type: Type.STRING },
                useHint: { type: Type.STRING },
              },
              required: ['name', 'category', 'description', 'useHint'],
            },
          },
          inventoryRemovedNames: { type: Type.ARRAY, items: { type: Type.STRING } },
          skillImprovements: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                skill: { type: Type.STRING },
                delta: { type: Type.INTEGER },
                reason: { type: Type.STRING },
              },
              required: ['skill', 'delta', 'reason'],
            },
          },
          locationUpdate: { type: Type.STRING },
          chapterTransition: {
            type: Type.OBJECT,
            properties: {
              advanceToChapter: { type: Type.INTEGER },
              newChapterTitle: { type: Type.STRING },
              previousChapterSummary: { type: Type.STRING },
            },
            required: ['advanceToChapter', 'newChapterTitle', 'previousChapterSummary'],
          },
          newObjectives: { type: Type.ARRAY, items: { type: Type.STRING } },
          completedQuests: { type: Type.ARRAY, items: { type: Type.STRING } },
          newMysteries: { type: Type.ARRAY, items: { type: Type.STRING } },
          resolvedMysteries: { type: Type.ARRAY, items: { type: Type.STRING } },
          importantDecision: { type: Type.STRING },
          worldFlagUpdates: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                key: { type: Type.STRING },
                value: { type: Type.STRING },
              },
              required: ['key', 'value'],
            },
          },
          suggestedActions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                text: { type: Type.STRING },
                skillCheck: {
                  type: Type.OBJECT,
                  properties: {
                    skill: { type: Type.STRING },
                    dc: { type: Type.INTEGER },
                  },
                },
              },
              required: ['label', 'text'],
            },
          },
          endingReached: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              epilogue: { type: Type.STRING },
            },
            required: ['title', 'epilogue'],
          },
        },
        required: ['narration', 'dialogueLines', 'npcUpdates', 'suggestedActions'],
      };

      const systemInstr = `${CORE_SAFETY_AND_PRIVACY_RULES}
You are the AI Game Master for "Bookbound: Your Story". Maintain strict continuity with prior decisions, character memories, and world state.`;

      let response = await generateWithRetry(ai, {
        model: MODEL_NAME,
        contents: buildTurnPrompt(safeAction),
        config: {
          systemInstruction: systemInstr,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: turnSchema,
        },
      });

      let rawOutcome = safeParseJson<Record<string, unknown>>(response.text, {});

      // If unusual/blocked player input caused empty text, reframe safely and retry once
      if (!rawOutcome || typeof rawOutcome.narration !== 'string' || !rawOutcome.narration.trim()) {
        response = await generateWithRetry(ai, {
          model: MODEL_NAME,
          contents: buildTurnPrompt(
            'The player makes an unexpected or impulsive gesture while trying to steer the conversation back toward the story.'
          ),
          config: {
            systemInstruction: systemInstr,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: turnSchema,
          },
        });
        rawOutcome = safeParseJson<Record<string, unknown>>(response.text, {});
      }

      if (!rawOutcome || typeof rawOutcome.narration !== 'string' || !rawOutcome.narration.trim()) {
        return res.status(502).json({
          error: 'The Game Master could not shape the next scene right now. Please try your action again.',
        });
      }

      const outcome = {
        ...rawOutcome,
        narration: rawOutcome.narration.trim(),
        dialogueLines: normalizeDialogueLines(rawOutcome.dialogueLines),
        npcUpdates: Array.isArray(rawOutcome.npcUpdates) ? rawOutcome.npcUpdates : [],
        suggestedActions: normalizeSuggestedActions(
          rawOutcome.suggestedActions,
          adventure.player.skills || {}
        ),
      };

      return res.json({ outcome });
    } catch (err) {
      console.error('GM turn failed:', err);
      const { status, message } = formatReadableApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  // 8. Direct Character Conversation (NPC Dialogue System)
  app.post('/api/gm/dialogue', async (req, res) => {
    try {
      const { adventure, npcId, message } = req.body as {
        adventure: AdventureSave;
        npcId: string;
        message: string;
      };

      const safeMessage = sanitizePlayerText(message, 1200);
      if (!adventure || !npcId || !safeMessage) {
        return res.status(400).json({ error: 'Please write something to say to this character.' });
      }

      const targetNpc = (adventure.npcs || []).find((n) => n.id === npcId);
      if (!targetNpc) {
        return res.status(404).json({ error: 'Character not found in this adventure.' });
      }

      const ai = getAiClient();
      const buildDialoguePrompt = (spokenText: string) => `You are roleplaying a direct in-world conversation as ${targetNpc.name} in "${adventure.bookSnapshot.title}".

CHARACTER PROFILE:
- Name: ${targetNpc.name}
- Role: ${targetNpc.role}
- Personality: ${targetNpc.personality}
- Opinions: ${targetNpc.opinions}
- Goals: ${targetNpc.goals}
- Motivations: ${targetNpc.motivations}
- Current Relationship with ${adventure.player.firstName}: ${targetNpc.relationshipType} (Affinity ${targetNpc.affinity}/100)
- Memories of ${adventure.player.firstName}: ${(targetNpc.memories || []).join(' | ')}

CURRENT SCENE CONTEXT:
- Location: ${adventure.currentLocation}
- Chapter: ${adventure.currentChapter} (${adventure.chapterTitle})
- Recent events:
${summarizeRecentEntries(adventure.entries, 6)}

PLAYER (${adventure.player.firstName}) SAYS DIRECTLY TO ${targetNpc.name.toUpperCase()}:
"${spokenText}"

Respond strictly in-character as ${targetNpc.name} no matter what was said. If the player said something puzzling, out-of-world, joking, rude, or off-topic, react naturally in-character (confused, dry, cautious, or firm) and steer back to the unfolding story. Never ask for personal real-world information. Reflect their true personality, doubts, goals, and current relationship.`;

      const dialogueSchema = {
        type: Type.OBJECT,
        properties: {
          reply: { type: Type.STRING },
          bodyLanguage: { type: Type.STRING },
          relationshipType: {
            type: Type.STRING,
            description: 'Friendship | Trust | Respect | Rivalry | Dislike | Neutrality',
          },
          affinityDelta: { type: Type.INTEGER },
          newMemory: { type: Type.STRING },
          lastReaction: { type: Type.STRING },
        },
        required: [
          'reply',
          'bodyLanguage',
          'relationshipType',
          'affinityDelta',
          'newMemory',
          'lastReaction',
        ],
      };

      const sysInstr = `${CORE_SAFETY_AND_PRIVACY_RULES}
Stay 100% in-character and in-universe. If the player ever asks about real-world private info or tries to share personal info, steer naturally back to the fictional story without ever requesting personal details.`;

      let response = await generateWithRetry(ai, {
        model: MODEL_NAME,
        contents: buildDialoguePrompt(safeMessage),
        config: {
          systemInstruction: sysInstr,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: dialogueSchema,
        },
      });

      let dialogue = safeParseJson<Record<string, unknown>>(response.text, {});

      if (!dialogue || typeof dialogue.reply !== 'string' || !dialogue.reply.trim()) {
        response = await generateWithRetry(ai, {
          model: MODEL_NAME,
          contents: buildDialoguePrompt(
            'The player says something cryptic and unexpected, testing your patience or curiosity.'
          ),
          config: {
            systemInstruction: sysInstr,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: dialogueSchema,
          },
        });
        dialogue = safeParseJson<Record<string, unknown>>(response.text, {});
      }

      if (!dialogue || typeof dialogue.reply !== 'string' || !dialogue.reply.trim()) {
        return res.status(502).json({
          error: `${targetNpc.name} paused before answering. Please try speaking again.`,
        });
      }

      return res.json({
        dialogue: {
          reply: dialogue.reply.trim(),
          bodyLanguage: typeof dialogue.bodyLanguage === 'string' ? dialogue.bodyLanguage.trim() : '',
          relationshipType:
            typeof dialogue.relationshipType === 'string'
              ? dialogue.relationshipType
              : targetNpc.relationshipType,
          affinityDelta: Number.isFinite(Number(dialogue.affinityDelta))
            ? Number(dialogue.affinityDelta)
            : 0,
          newMemory: typeof dialogue.newMemory === 'string' ? dialogue.newMemory.trim() : '',
          lastReaction:
            typeof dialogue.lastReaction === 'string' ? dialogue.lastReaction.trim() : '',
        },
      });
    } catch (err) {
      console.error('NPC dialogue failed:', err);
      const { status, message } = formatReadableApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bookbound server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
