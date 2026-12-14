import { BUILTIN_BOOKS } from '../data/builtinBooks';
import {
  AdventureSave,
  BookDefinition,
  GameSettings,
  PlayerCharacter,
} from '../types/game';

const KEYS = {
  CUSTOM_BOOKS: 'bookbound_custom_books_v1',
  ADVENTURES: 'bookbound_adventures_v1',
  ACTIVE_ADVENTURE_ID: 'bookbound_active_adventure_id_v1',
  PLAYER_PROFILE: 'bookbound_player_profile_v1',
  SETTINGS: 'bookbound_settings_v1',
};

export const DEFAULT_SETTINGS: GameSettings = {
  narrativeStyle: 'Balanced',
  diceSoundEnabled: true,
  showDiceDetails: true,
  readingTextSize: 'Standard',
};

export const DEFAULT_PLAYER_PROFILE: PlayerCharacter = {
  firstName: 'Rowan',
  appearance: {
    hair: 'Windswept dark chestnut hair',
    eyes: 'Sharp hazel eyes',
    build: 'Agile and steady-footed',
    distinguishingTrait: 'A silver pocket compass worn on a cord',
    cloakColor: '#4A5D4E',
  },
  clothing: 'Weathered canvas jacket over a sturdy linen shirt and worn boots',
  personality: 'Curious, level-headed under pressure, slow to judge yet protective of allies',
  strengths: ['Keen observer', 'Calm mediator', 'Quick thinker'],
  weaknesses: ['Overthinks tough choices', 'Stubborn once decided'],
  preferredApproach: 'Observation & Strategy',
  skills: {
    Survival: 3,
    Persuasion: 3,
    Athletics: 2,
    Perception: 4,
    Lore: 3,
    Craftiness: 2,
  },
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function sanitizeAdventureRecord(raw: AdventureSave): AdventureSave {
  return {
    ...raw,
    adventureName: raw.adventureName || 'Untitled Adventure',
    currentChapter: Number(raw.currentChapter) || 1,
    chapterTitle: raw.chapterTitle || 'Chapter 1',
    currentLocation: raw.currentLocation || 'Opening Scene',
    sceneIllustrationKey: raw.sceneIllustrationKey || 'library_sanctuary',
    chapters: Array.isArray(raw.chapters) ? raw.chapters : [],
    entries: Array.isArray(raw.entries) ? raw.entries : [],
    npcs: Array.isArray(raw.npcs) ? raw.npcs : [],
    inventory: Array.isArray(raw.inventory) ? raw.inventory : [],
    objectives: Array.isArray(raw.objectives) ? raw.objectives : [],
    completedQuests: Array.isArray(raw.completedQuests) ? raw.completedQuests : [],
    mysteries: Array.isArray(raw.mysteries) ? raw.mysteries : [],
    importantDecisions: Array.isArray(raw.importantDecisions) ? raw.importantDecisions : [],
    worldFlags: raw.worldFlags && typeof raw.worldFlags === 'object' ? raw.worldFlags : {},
    suggestedActions: Array.isArray(raw.suggestedActions) ? raw.suggestedActions : [],
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}

export function loadCustomBooks(): BookDefinition[] {
  const list = safeRead<BookDefinition[]>(KEYS.CUSTOM_BOOKS, []);
  return Array.isArray(list) ? list : [];
}

export function saveCustomBooks(books: BookDefinition[]): void {
  safeWrite(KEYS.CUSTOM_BOOKS, books);
}

export function loadAllBooks(): BookDefinition[] {
  const custom = loadCustomBooks();
  return [...BUILTIN_BOOKS, ...custom];
}

export function loadAdventures(): AdventureSave[] {
  const list = safeRead<AdventureSave[]>(KEYS.ADVENTURES, []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((a) => a && typeof a === 'object' && a.id && a.bookSnapshot && a.player)
    .map(sanitizeAdventureRecord)
    .sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
}

export function saveAdventures(adventures: AdventureSave[]): void {
  if (safeWrite(KEYS.ADVENTURES, adventures)) return;

  // Compact oversized chapter snapshots if localStorage quota is tight
  const compacted = adventures.map((adv) => ({
    ...adv,
    bookSnapshot: {
      ...adv.bookSnapshot,
      userChapters: adv.bookSnapshot.userChapters?.slice(0, 2).map((c) => ({
        title: c.title,
        content: c.content.slice(0, 1200),
      })),
    },
    entries: adv.entries.slice(-80),
  }));
  safeWrite(KEYS.ADVENTURES, compacted);
}

export function upsertAdventure(adventure: AdventureSave): AdventureSave[] {
  const existing = loadAdventures();
  const idx = existing.findIndex((a) => a.id === adventure.id);
  const updated = sanitizeAdventureRecord({
    ...adventure,
    updatedAt: new Date().toISOString(),
  });
  if (idx >= 0) {
    existing[idx] = updated;
  } else {
    existing.unshift(updated);
  }
  saveAdventures(existing);
  setActiveAdventureId(updated.id);
  return loadAdventures();
}

export function deleteAdventureById(id: string): AdventureSave[] {
  const next = loadAdventures().filter((a) => a.id !== id);
  saveAdventures(next);
  if (getActiveAdventureId() === id) {
    setActiveAdventureId(next[0]?.id ?? null);
  }
  return next;
}

export function getActiveAdventureId(): string | null {
  return safeRead<string | null>(KEYS.ACTIVE_ADVENTURE_ID, null);
}

export function setActiveAdventureId(id: string | null): void {
  safeWrite(KEYS.ACTIVE_ADVENTURE_ID, id);
}

export function loadPlayerProfile(): PlayerCharacter {
  const stored = safeRead<PlayerCharacter>(KEYS.PLAYER_PROFILE, DEFAULT_PLAYER_PROFILE);
  return {
    ...DEFAULT_PLAYER_PROFILE,
    ...stored,
    appearance: {
      ...DEFAULT_PLAYER_PROFILE.appearance,
      ...(stored?.appearance || {}),
    },
    strengths: Array.isArray(stored?.strengths)
      ? stored.strengths
      : DEFAULT_PLAYER_PROFILE.strengths,
    weaknesses: Array.isArray(stored?.weaknesses)
      ? stored.weaknesses
      : DEFAULT_PLAYER_PROFILE.weaknesses,
    skills:
      stored?.skills && typeof stored.skills === 'object'
        ? stored.skills
        : DEFAULT_PLAYER_PROFILE.skills,
  };
}

export function savePlayerProfile(profile: PlayerCharacter): void {
  safeWrite(KEYS.PLAYER_PROFILE, profile);
}

export function loadSettings(): GameSettings {
  const stored = safeRead<GameSettings>(KEYS.SETTINGS, DEFAULT_SETTINGS);
  return { ...DEFAULT_SETTINGS, ...stored };
}

export function saveSettings(settings: GameSettings): void {
  safeWrite(KEYS.SETTINGS, settings);
}
